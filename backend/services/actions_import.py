"""Read a user-selected note without persisting files or following DOCX relationships."""
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, BadZipFile

from lxml import etree

MAX_UPLOAD = 10 * 1024 * 1024
MAX_TEXT = 100000
W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


def read_note(stream, filename):
    name = str(filename or '').replace('\\', '/').split('/')[-1]
    extension = Path(name).suffix.lower()
    if extension not in ('.txt', '.docx'):
        raise ValueError('Choose a TXT or DOCX note.')
    stream.seek(0)
    raw = stream.read(MAX_UPLOAD + 1)
    if not raw or len(raw) > MAX_UPLOAD:
        raise ValueError('Choose a nonempty note of up to 10 MB.')
    if extension == '.txt':
        try:
            text = raw.decode('utf-16' if raw.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig')
        except UnicodeDecodeError as exc:
            raise ValueError('Save the TXT file as UTF-8 or UTF-16 and try again.') from exc
    else:
        try:
            with ZipFile(BytesIO(raw)) as archive:
                entries = archive.infolist()
                names = [entry.filename for entry in entries]
                if len(entries) > 2000 or len(names) != len(set(names)) or sum(entry.file_size for entry in entries) > 40 * 1024 * 1024:
                    raise ValueError('The DOCX package is too large or contains duplicate entries.')
                if 'word/document.xml' not in names or '[Content_Types].xml' not in names:
                    raise ValueError('This is not a DOCX document.')
                if any(entry.flag_bits & 1 or 'vbaproject' in entry.filename.lower() for entry in entries):
                    raise ValueError('Encrypted or macro-enabled documents are unsupported. Choose a plain DOCX copy.')
                if archive.getinfo('word/document.xml').file_size > 8 * 1024 * 1024:
                    raise ValueError('The DOCX text is too large.')
                # Read only document.xml in memory. No archive extraction, external
                # relationship fetch, picture decoder, macro or model is involved.
                xml = archive.read('word/document.xml')
            root = etree.fromstring(xml, etree.XMLParser(resolve_entities=False, load_dtd=False, no_network=True))
            if root.getroottree().docinfo.doctype:
                raise ValueError('Document XML with a DTD is unsupported.')
            lines = []
            for paragraph in root.iter(W + 'p'):
                pieces = []
                for item in paragraph.iter():
                    if item.tag == W + 't': pieces.append(item.text or '')
                    elif item.tag == W + 'tab': pieces.append('\t')
                    elif item.tag in (W + 'br', W + 'cr'): pieces.append('\n')
                lines.append(''.join(pieces))
            text = '\n\n'.join(lines)
        except (BadZipFile, KeyError, RuntimeError, etree.XMLSyntaxError) as exc:
            raise ValueError('The DOCX file is damaged or unsupported.') from exc
    if '\x00' in text:
        raise ValueError('The note contains unsupported binary text.')
    if len(text.encode('utf-16-le')) // 2 > MAX_TEXT:
        raise ValueError('A note supports up to 100,000 characters. Split this document into smaller notes.')
    return {'title': Path(name).stem[:120] or 'Imported note', 'text': text, 'filename': name,
            'notice': 'Text only: document formatting, pictures, headers and embedded files are not imported.' if extension == '.docx' else 'Review this text, then save it as a note.'}
