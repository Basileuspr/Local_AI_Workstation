from io import BytesIO
from zipfile import ZipFile, ZIP_DEFLATED

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from services.actions_import import read_note


def package(xml, extra=None):
    output = BytesIO()
    with ZipFile(output, 'w', compression=ZIP_DEFLATED) as archive:
        archive.writestr('[Content_Types].xml', '<Types/>')
        archive.writestr('word/document.xml', xml)
        for key, value in (extra or {}).items(): archive.writestr(key, value)
    output.seek(0)
    return output


def test_plain_text_bom_and_filename_are_preserved_without_paths():
    value = read_note(BytesIO('Night Light — 12:15 AM'.encode('utf-8-sig')), r'C:\private\routine.txt')
    assert value['text'] == 'Night Light — 12:15 AM'
    assert value['filename'] == 'routine.txt'
    assert read_note(BytesIO('A UTF16 note'.encode('utf-16')), 'note.txt')['text'] == 'A UTF16 note'


def test_docx_reads_text_and_tables_without_following_relationships():
    xml = '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>First</w:t><w:tab/><w:t>step</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Table cell</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>'
    result = read_note(package(xml, {'word/_rels/document.xml.rels': '<Relationship Target="https://never-contact.invalid/private" TargetMode="External"/>'}), 'routine.docx')
    assert result['text'] == 'First\tstep\n\nTable cell'
    assert 'Text only' in result['notice']


@pytest.mark.parametrize('filename,raw,message', [
    ('test.exe', b'plain', 'TXT or DOCX'), ('empty.txt', b'', 'nonempty'),
    ('binary.txt', b'text\x00binary', 'binary'), ('utf8.txt', b'\xffoops', 'UTF-8'),
    ('large.txt', b'x' * 100001, '100,000'), ('broken.docx', b'not zip', 'damaged'),
], ids=['extension', 'empty', 'binary', 'encoding', 'text-limit', 'damaged-docx'])
def test_rejects_invalid_input(filename, raw, message):
    with pytest.raises(ValueError, match=message): read_note(BytesIO(raw), filename)


def test_macro_dtd_and_zip_expansion_are_rejected():
    with pytest.raises(ValueError, match='macro'):
        read_note(package('<document/>', {'word/vbaProject.bin': b'x'}), 'test.docx')
    with pytest.raises(ValueError, match='DTD'):
        read_note(package('<!DOCTYPE document [<!ENTITY x SYSTEM "file:///never-read">]><document>&x;</document>'), 'test.docx')
    with pytest.raises(ValueError, match='too large'):
        read_note(package('<document/>', {'large.bin': b'x' * (40 * 1024 * 1024)}), 'test.docx')
    from services import actions_import
    original = actions_import.MAX_UPLOAD
    try:
        actions_import.MAX_UPLOAD = 20
        with pytest.raises(ValueError, match='10 MB'): read_note(BytesIO(b'x' * 21), 'test.txt')
    finally: actions_import.MAX_UPLOAD = original


def test_route_returns_text_only_and_no_store():
    from routes.workspaces import router
    app = FastAPI(); app.include_router(router)
    with TestClient(app) as client:
        response = client.post('/workspaces/actions/import', files={'file': ('note.txt', b'A private note', 'text/plain')})
        assert response.status_code == 200
        assert response.headers['cache-control'] == 'no-store'
        assert response.json()['text'] == 'A private note'
        assert client.post('/workspaces/actions/import', files={'file': ('bad.exe', b'x')}).status_code == 400
