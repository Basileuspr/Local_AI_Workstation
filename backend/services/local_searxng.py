"""One loopback search operation, separate from general public URL retrieval."""
import asyncio
import os
from pathlib import Path
import subprocess
import sys

import httpx

from services.web_access import WebError

SEARCH_URL = 'http://127.0.0.1:8888/search'
# This optional installation marker belongs to the trusted Python environment.
# Neither an API request nor the settings database selects an executable.
HOME_FILE = Path(sys.prefix) / 'searxng-home.txt'
_START_ENV = {'SYSTEMROOT', 'WINDIR', 'SYSTEMDRIVE', 'USERPROFILE', 'LOCALAPPDATA',
              'APPDATA', 'PROGRAMDATA', 'PATH', 'TEMP', 'TMP', 'PROGRAMFILES'}
_child = None


async def close():
    global _child
    child, _child = _child, None
    if child is None or child.returncode is not None:
        return
    # The managed helper also exits on EOF if the backend crashes.
    child.stdin.close()
    try:
        await asyncio.wait_for(child.wait(), timeout=3)
    except TimeoutError:
        if child.returncode is None:
            child.kill()
        await child.wait()


async def _ensure_running():
    """Called under the shared web request lock. External instances run independently."""
    global _child
    if _child is not None and _child.returncode is None:
        return
    if not HOME_FILE.is_file():
        return
    try:
        home = Path(HOME_FILE.read_text(encoding='utf-8-sig').strip())
        if not home.is_absolute() or home.drive.startswith('\\\\'):
            raise ValueError()
        _child = await asyncio.create_subprocess_exec(
            str(home / 'venv' / 'Scripts' / 'python.exe'), '-I', '-X', 'utf8',
            str(home / 'serve_local.py'), '--workstation', cwd=home,
            env={k: v for k, v in os.environ.items() if k.upper() in _START_ENV},
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        # Do not send a query to an unrelated process occupying the port.
        line = await asyncio.wait_for(_child.stdout.readline(), timeout=20)
        if line.strip() != b'ready' or _child.returncode is not None:
            raise ValueError()
    except asyncio.CancelledError:
        await close()
        raise
    except (OSError, ValueError, TimeoutError, NotImplementedError):
        await close()
        raise WebError('Local SearXNG could not start. Check its installation and whether port 8888 is free.') from None


async def search_body(query, access):
    """Never follow redirects, use proxy settings or pass credentials to the local server."""
    async with access.request_slot({}) as reserve:
        await _ensure_running()
        reserve()
        try:
            async with asyncio.timeout(20), httpx.AsyncClient(
                timeout=15, trust_env=False, follow_redirects=False, transport=access.transport
            ) as client:
                async with client.stream('POST', SEARCH_URL,
                                         data={'q': query, 'format': 'json', 'safesearch': 1},
                                         headers={'Accept': 'application/json', 'Accept-Encoding': 'identity'}) as response:
                    if response.status_code != 200:
                        raise WebError('Local SearXNG rejected the search. Check that JSON search is enabled.')
                    if response.headers.get('content-encoding', 'identity').lower() != 'identity':
                        raise WebError('Unexpected compression from local SearXNG.')
                    body = bytearray()
                    async for chunk in response.aiter_bytes():
                        if len(body) + len(chunk) > 1024 * 1024:
                            raise WebError('Local SearXNG response exceeded 1 MB.')
                        body.extend(chunk)
                    return body
        except (httpx.HTTPError, TimeoutError):
            raise WebError('Local SearXNG is unavailable. Check that it is running on 127.0.0.1 port 8888.') from None
