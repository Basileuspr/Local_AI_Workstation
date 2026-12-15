"""Full-resolution edits to a single, versioned Image Manager original."""
import hashlib
from io import BytesIO
import os
from pathlib import Path
import sqlite3
import tempfile

from PIL import Image, ImageOps, PngImagePlugin
from PIL.ExifTags import Base as Tag, IFD

from . import image_vault
from .image_manager import now, path_key
from .image_manager_metadata import image_metadata, open_local_image, signature
from .image_manager_storage import no_links
from .image_manager_trash import digest


def _source(manager, identifier):
    record, path = manager.image_path(identifier)
    if (path.resolve(strict=True) != path or path_key(path) != record['key'] or path.is_relative_to(manager.directory)
            or Image.registered_extensions().get(path.suffix.lower()) != record['format']):
        raise ValueError('Check the original file name, format and folder before editing.')
    return record, path


def _version(record, sha256):
    # Keep nanosecond times and file IDs out of JavaScript number conversions.
    identity = (record['id'], record['key'], record['signature'], sha256)
    return hashlib.sha256(repr(identity).encode()).hexdigest()


def open_edit(manager, identifier):
    record, path = _source(manager, identifier)
    data = path.read_bytes()
    sha256 = hashlib.sha256(data).hexdigest()
    image_vault.require_public(sha256)
    if signature(no_links(path).stat()) != record['signature']:
        raise ValueError('The image changed while opening it. Scan the folder again.')
    mime = {'PNG': 'image/png', 'JPEG': 'image/jpeg', 'WEBP': 'image/webp'}.get(record['format'])
    if not mime:
        # The editor worker accepts the above formats. Decode other catalog
        # formats (including TIFF) without changing the file on disk.
        output = BytesIO()
        with open_local_image(BytesIO(data)) as original, ImageOps.exif_transpose(original) as upright:
            with upright.convert('RGBA') as pixels:
                pixels.info.clear()
                pixels.save(output, 'PNG', icc_profile=original.info.get('icc_profile'))
        data, mime = output.getvalue(), 'image/png'
    return data, mime, _version(record, sha256)


def _metadata(original):
    # Pixels are now upright sRGB. Never copy stale EXIF rotation, embedded
    # thumbnails, dimensions, color profiles or TIFF storage offsets.
    options = {}
    if original.format in {'JPEG', 'PNG', 'WEBP', 'TIFF', 'AVIF'}:
        source = original.getexif()
        exif = Image.Exif()
        for tag in (Tag.ImageDescription, Tag.Make, Tag.Model, Tag.Software, Tag.DateTime,
                    Tag.Artist, Tag.Copyright, Tag.DateTimeOriginal, Tag.DateTimeDigitized):
            if tag in source:
                exif[tag] = source[tag]
        camera = source.get_ifd(IFD.Exif)
        if camera:
            stale = {Tag.MakerNote, Tag.ColorSpace, Tag.ExifImageWidth, Tag.ExifImageHeight, Tag.ExifInteroperabilityOffset}
            exif[IFD.Exif] = {key: value for key, value in camera.items() if key not in stale}
        if IFD.GPSInfo in source:
            exif[IFD.GPSInfo] = source.get_ifd(IFD.GPSInfo)
        if exif:
            options['exif'] = exif
    if original.format in {'JPEG', 'PNG', 'TIFF'} and 'dpi' in original.info:
        options['dpi'] = original.info['dpi']
    if original.format == 'PNG':
        text = PngImagePlugin.PngInfo()
        for key, value in original.text.items():
            if key.lower() not in ('xml:com.adobe.xmp', 'raw profile type exif'):
                text.add_text(key, value)
        options['pnginfo'] = text
    return options


def _encode(upload, record, source, output):
    fmt = record['format']
    try:
        with Image.open(upload, formats=['PNG']) as pixels:
            bounds = sorted((record['width'], record['height']))
            if getattr(pixels, 'n_frames', 1) != 1 or any(a > b for a, b in zip(sorted(pixels.size), bounds)):
                raise ValueError('Save a single still image within the original dimensions.')
            pixels.load()
            pixels.info.clear()
            with open_local_image(source) as original:
                options = _metadata(original)
            if fmt == 'JPEG':
                options.update(quality=95, subsampling=0)
            elif fmt == 'WEBP':
                options['lossless'] = True
            elif fmt == 'AVIF':
                options['quality'] = 95
            elif fmt == 'TIFF':
                options['compression'] = 'tiff_deflate'
            with pixels.convert('RGB' if fmt in {'JPEG', 'BMP'} else 'RGBA') as converted:
                converted.save(output, fmt, **options)
            return pixels.size
    except Image.UnidentifiedImageError as error:
        raise ValueError('The edited image could not be decoded. Try the edit again.') from error


def _copy_path(db, source):
    for number in range(1, 10001):
        suffix = '' if number == 1 else f' ({number})'
        candidate = source.with_name(f'{source.stem} - Copy{suffix}{source.suffix}')
        if not os.path.lexists(candidate) and not db.execute('SELECT 1 FROM images WHERE key=?', (path_key(candidate),)).fetchone():
            return candidate
    raise ValueError('No free copy name was found beside this image.')


def _check_version(manager, record, path, version):
    sha256 = digest(manager, path, record['signature'])
    image_vault.require_public(sha256)
    if _version(record, sha256) != version:
        raise ValueError('The original changed since you opened it. Reopen the image before saving.')


def save_edit(manager, identifier, version, mode, upload):
    if mode not in ('replace', 'copy'):
        raise ValueError('Choose Save or Save a copy.')
    with manager.lock:
        if manager.job and manager.job['status'] == 'running':
            raise ValueError('Wait for the current Image Manager task to finish, then save again.')
        record, source = _source(manager, identifier)
        _check_version(manager, record, source, version)
        if mode == 'replace' and not os.access(source, os.W_OK):
            raise ValueError('The original is read-only. Try Save a copy.')
        temporary = None
        installed = False
        try:
            with tempfile.NamedTemporaryFile(dir=source.parent, prefix='.image-edit-', delete=False) as output:
                temporary = Path(output.name)
                size = _encode(upload, record, source, output)
                output.flush()
                os.fsync(output.fileno())
            with open_local_image(temporary) as check:
                check.load()
                if check.size != size or check.format != record['format']:
                    raise ValueError('The encoded image did not pass verification.')
            metadata = image_metadata(temporary)
            edited_hash = digest(manager, temporary, metadata['signature'])
            image_vault.require_public(edited_hash)
            with manager.database() as db:
                db.execute('BEGIN IMMEDIATE')
                current, path = _source(manager, identifier)
                _check_version(manager, current, path, version)
                target = source if mode == 'replace' else _copy_path(db, source)
                relative = str(target.relative_to(record['folder_path']))
                saved = manager._upsert(db, record['folder_id'], relative, target, metadata, now(),
                                        favorite=current['favorite'], tags=current['tags'])
                db.execute('UPDATE images SET sha256=?, hidden=? WHERE id=?', (edited_hash, current['hidden'], saved))
                # Stage catalog changes before publishing the fully written file.
                # A failed rename rolls the transaction back. Copies never clobber.
                if (signature(no_links(temporary).stat()) != metadata['signature']
                        or signature(no_links(source).stat()) != record['signature']):
                    raise ValueError('A file changed during the save. Reopen the image.')
                if mode == 'replace':
                    os.replace(temporary, source)
                    temporary = None
                elif os.name == 'nt':
                    os.rename(temporary, target)
                    temporary = None
                else:
                    os.link(temporary, target)
                installed = True
            return manager.image(saved)
        except sqlite3.Error as error:
            if installed:
                raise ValueError('File saved, but the catalog needs a refresh. Scan the folder again.') from error
            raise ValueError('Could not update the catalog. The original is unchanged.') from error
        finally:
            if temporary is not None:
                no_links(temporary).unlink(missing_ok=True)
