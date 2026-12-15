import hashlib
from io import BytesIO
import os
import shutil
import sqlite3

from fastapi import FastAPI
from fastapi.testclient import TestClient
from PIL import Image, PngImagePlugin
import pytest

from services import image_manager_edits as edits, image_vault
from services.image_manager import ImageManager


def png(size=(17, 26)):
    output = BytesIO()
    Image.new('RGBA', size, (255, 0, 0, 128)).save(output, 'PNG')
    return output.getvalue()


def scan(manager, folder, kind='scan'):
    manager.start(kind, {'folder_ids': [folder]})
    manager.worker.join(10)
    assert manager.job['status'] == 'complete', manager.job


@pytest.fixture
def catalog(tmp_path, monkeypatch):
    from routes import image_manager as routes
    manager = ImageManager(tmp_path / 'catalog')
    monkeypatch.setattr(routes, 'manager', manager)
    monkeypatch.setattr(image_vault, 'ROOT', tmp_path / 'locks')
    app = FastAPI()
    app.include_router(routes.router)
    folder = tmp_path / 'photos'
    (folder / 'trip').mkdir(parents=True)
    with TestClient(app) as client:
        yield manager, client, folder / 'trip', manager.add_folder(str(folder))['id']


def save(client, url, version, mode='replace', data=None):
    return client.post(url, data={'mode': mode, 'version': version},
                       files={'image': ('../ignored.png', png() if data is None else data, 'image/png')})


@pytest.mark.parametrize('ext,fmt', [('JPG', 'JPEG'), ('jpeg', 'JPEG'), ('png', 'PNG'), ('webp', 'WEBP'),
                                    ('bmp', 'BMP'), ('tif', 'TIFF'), ('gif', 'GIF'), ('avif', 'AVIF')])
def test_save_original_and_refresh_without_rescan(catalog, ext, fmt):
    manager, client, folder, src = catalog
    file = folder / f'original.{ext}'
    Image.new('RGB', (60, 40), 'blue').save(file)
    duplicate = folder / f'other.{ext}'
    shutil.copy2(file, duplicate)
    before = file.read_bytes()
    scan(manager, src)
    scan(manager, src, 'duplicates')
    assert len(manager.duplicates()) == 1
    item = manager.query(search='original')['images'][0]
    identifier = item['id']
    manager.metadata([identifier], favorite=True, hidden=True, tags=['Trip'])
    preview = manager.thumbnail(identifier)
    url = f'/image-manager/images/{identifier}/edit'
    opened = client.get(url)
    assert opened.status_code == 200 and opened.headers['cache-control'] == 'no-store'
    assert opened.headers['content-type'] in ('image/jpeg', 'image/png', 'image/webp')
    assert Image.open(BytesIO(opened.content)).size == (60, 40)
    assert file.read_bytes() == before
    response = save(client, url, opened.headers['x-image-version'])
    assert response.status_code == 200, response.text
    saved, path = manager.image_path(identifier)
    assert saved == response.json() and path == file
    assert saved['signature'] != item['signature'] and saved['format'] == fmt
    assert saved['favorite'] and saved['hidden'] and saved['tags'] == ['Trip']
    assert saved['sha256'] == hashlib.sha256(file.read_bytes()).hexdigest()
    assert manager.duplicates() == [] and duplicate.read_bytes() == before
    assert manager.thumbnail(identifier) != preview
    assert set(folder.iterdir()) == {file, duplicate}
    with Image.open(file) as result:
        assert result.format == fmt and result.size == (17, 26)
        assert result.convert('RGB').getpixel((0, 0))[0] > 230
        if fmt in ('PNG', 'WEBP', 'TIFF'):
            assert result.getpixel((0, 0))[3] == 128
    assert ImageManager(manager.directory).image_path(identifier)[0] == saved
    assert save(client, url, opened.headers['x-image-version']).status_code == 422


def test_copy_keeps_original_and_uses_independent_unused_name(catalog):
    manager, client, folder, src = catalog
    file = folder / 'original.png'
    info = PngImagePlugin.PngInfo()
    info.add_text('parameters', 'example settings')
    Image.new('RGB', (60, 40)).save(file, pnginfo=info)
    occupied = folder / 'original - Copy.png'
    occupied.write_bytes(b'leave me alone')
    before = file.read_bytes()
    scan(manager, src)
    identifier = manager.query()['images'][0]['id']
    manager.metadata([identifier], favorite=True, hidden=True, tags=['Trip'])
    original = manager.image(identifier)
    url = f'/image-manager/images/{identifier}/edit'
    response = save(client, url, client.get(url).headers['x-image-version'], 'copy')
    assert response.status_code == 200, response.text
    saved, path = manager.image_path(response.json()['id'])
    assert saved['id'] != identifier and saved['hidden'] and saved['favorite'] and saved['tags'] == ['Trip']
    assert path == folder / 'original - Copy (2).png' and occupied.read_bytes() == b'leave me alone'
    assert file.read_bytes() == before and manager.image(identifier) == original
    assert manager.query(visibility='hidden')['total'] == 2
    with Image.open(path) as result:
        assert result.text['parameters'] == 'example settings'


def test_save_keeps_capture_date_without_applying_orientation_twice(catalog):
    manager, client, folder, src = catalog
    file = folder / 'camera.jpg'
    exif = Image.Exif()
    exif[274] = 6
    exif[34665] = {36867: '2020:04:27 09:00:00', 40962: 60, 40963: 40}
    Image.new('RGB', (60, 40)).save(file, exif=exif)
    scan(manager, src)
    item = manager.query()['images'][0]
    url = f"/image-manager/images/{item['id']}/edit"
    result = save(client, url, client.get(url).headers['x-image-version'])
    assert result.status_code == 200, result.text
    saved = result.json()
    assert (saved['width'], saved['height']) == (17, 26)
    assert saved['date'] == '2020-04-27T09:00:00' and saved['date_source'] == 'EXIF'
    with Image.open(file) as updated:
        assert updated.getexif().get(274, 1) == 1


def test_requires_a_version_for_the_selected_image_and_an_explicit_save_mode(catalog):
    manager, client, folder, src = catalog
    first, second = folder / 'first.png', folder / 'second.png'
    first.write_bytes(png((80, 40)))
    shutil.copy2(first, second)
    scan(manager, src)
    urls = [f"/image-manager/images/{item['id']}/edit" for item in manager.query(sort='name')['images']]
    version = client.get(urls[0]).headers['x-image-version']
    assert save(client, urls[0], '').status_code == 422
    assert save(client, urls[0], version, 'unknown').status_code == 422
    assert save(client, urls[1], version).status_code == 422
    assert first.read_bytes() == second.read_bytes() == png((80, 40))


def test_changed_folder_cannot_redirect_an_edit(catalog):
    manager, client, folder, src = catalog
    file = folder / 'test.png'
    file.write_bytes(png((80, 40)))
    scan(manager, src)
    url = f"/image-manager/images/{manager.query()['images'][0]['id']}/edit"
    version = client.get(url).headers['x-image-version']
    moved = folder.with_name('moved')
    folder.rename(moved)
    try:
        folder.symlink_to(moved, target_is_directory=True)
    except OSError:
        if os.name != 'nt':
            raise
        import _winapi
        _winapi.CreateJunction(str(moved), str(folder))
    try:
        assert client.get(url).status_code == 422
        assert save(client, url, version).status_code == 422
        assert save(client, url, version, 'copy').status_code == 422
        assert (moved / file.name).read_bytes() == png((80, 40))
    finally:
        if folder.is_symlink():
            folder.unlink()
        else:
            folder.rmdir()


@pytest.mark.parametrize('case', ['rescan', 'tamper', 'changed', 'forgotten', 'busy', 'locked', 'invalid',
                                  'oversized', 'animated', 'write', 'catalog', 'replace', 'during'])
def test_failure_leaves_original_and_catalog_intact(catalog, monkeypatch, case):
    manager, client, folder, src = catalog
    file = folder / 'picture.png'
    Image.new('RGB', (60, 40)).save(file)
    scan(manager, src)
    item = manager.query()['images'][0]
    url = f"/image-manager/images/{item['id']}/edit"
    version = client.get(url).headers['x-image-version']
    data = png()
    if case in ('rescan', 'changed'):
        Image.new('RGB', (60, 40), 'blue').save(file)
        if case == 'rescan':
            scan(manager, src)
    elif case == 'tamper':
        stat = file.stat()
        file.write_bytes(b'x' * stat.st_size)
        os.utime(file, ns=(stat.st_atime_ns, stat.st_mtime_ns))
    elif case == 'forgotten':
        manager.forget_folder(src)
    elif case == 'busy':
        manager.job = {'status': 'running'}
    elif case == 'locked':
        monkeypatch.setattr(image_vault, 'locked_hashes', lambda: {hashlib.sha256(file.read_bytes()).hexdigest()})
        assert client.get(url).status_code == 422
    elif case == 'invalid':
        data = b'not an image'
    elif case == 'oversized':
        data = png((61, 40))
    elif case == 'animated':
        output = BytesIO()
        Image.new('RGB', (4, 3)).save(output, 'PNG', save_all=True, append_images=[Image.new('RGB', (4, 3), 'red')])
        data = output.getvalue()
    elif case == 'catalog':
        def fail(*args, **kwargs):
            raise sqlite3.OperationalError('database full')
        monkeypatch.setattr(manager, '_upsert', fail)
    elif case in ('replace', 'write'):
        def fail(*args):
            raise OSError('disk failure')
        monkeypatch.setattr(os, 'replace' if case == 'replace' else 'fsync', fail)
    elif case == 'during':
        encode = edits._encode
        def change(*args):
            result = encode(*args)
            file.write_bytes(b'newer version')
            return result
        monkeypatch.setattr(edits, '_encode', change)
    before = file.read_bytes()
    assert save(client, url, version, data=data).status_code == 422
    assert file.read_bytes() == (b'newer version' if case == 'during' else before)
    assert list(folder.iterdir()) == [file]
    if case not in ('rescan', 'forgotten'):
        assert manager.image(item['id'])['signature'] == item['signature']
