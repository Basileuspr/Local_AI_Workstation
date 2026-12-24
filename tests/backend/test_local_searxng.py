"""Local provider and managed lifecycle with no external or loopback traffic."""
import asyncio
from types import SimpleNamespace
from urllib.parse import parse_qs

import httpx
import pytest

from services import local_searxng as local, web_search, web_state
from services.web_access import WebError, HOURLY_LIMIT
from test_web_system import transport


@pytest.fixture(autouse=True)
def isolated(monkeypatch, tmp_path):
    monkeypatch.setenv('LAW_WEB_SYSTEM_DIR', str(tmp_path / 'web'))
    monkeypatch.setenv('LAW_BRAVE_SEARCH_API_KEY', 'fixture-credential')
    monkeypatch.setattr(web_search, '_session_key', '')
    monkeypatch.setattr(local, 'HOME_FILE', tmp_path / 'searxng-home.txt')
    monkeypatch.setattr(local, '_child', None)


def test_fixed_local_search_and_public_results(tmp_path, monkeypatch):
    def respond(req):
        assert req.method == 'POST' and str(req.url) == 'http://127.0.0.1:8888/search'
        assert parse_qs(req.content.decode()) == {'q': ['heat & light'], 'format': ['json'], 'safesearch': ['1']}
        assert not {'x-subscription-token', 'cookie', 'authorization'} & set(req.headers)
        return httpx.Response(200, json={'results': [
            {'url': 'http://127.0.0.1:8888/'}, {'url': 'http://10.0.0.1/'},
            {'url': 'https://example.com/?token=SECRET'}, {'url': 'file:///tmp/private'},
            {'url': 'https://example.com/?utm_source=ad', 'title': '<b>First</b>', 'content': 'Clean <i>text</i>'},
            {'url': 'https://example.com/'}]})

    retriever, _, requests = transport(tmp_path, respond)
    client = httpx.AsyncClient

    def make_client(**kwargs):
        assert kwargs['trust_env'] is False and kwargs['follow_redirects'] is False
        return client(**kwargs)

    monkeypatch.setattr(httpx, 'AsyncClient', make_client)
    cfg = web_search.search_config({'provider': 'local_searxng'})
    assert web_state.setting('search') == {'provider': 'local_searxng', 'endpoint': ''}
    for values in ({'endpoint': 'http://localhost:8000/'}, {'api_key': 'bad'}):
        with pytest.raises(WebError, match='fixed'):
            web_search.search_config({'provider': 'local_searxng', **values})
    with pytest.raises(WebError, match='credentials'):
        asyncio.run(web_search.search('token=not-for-search', retriever, cfg))
    assert not requests
    # A modified stored setting cannot redirect the request.
    cfg['endpoint'] = 'https://other.example.com/'
    rows = asyncio.run(web_search.search('heat & light', retriever, cfg))
    assert len(rows) == 1 and len(requests) == 1
    assert rows[0]['provider'] == 'local_searxng' and rows[0]['url'] == 'https://example.com/'
    assert rows[0]['title'] == 'First' and rows[0]['snippet'] == 'Clean text'


@pytest.mark.parametrize('response, message', [
    (httpx.Response(307, headers={'location': 'http://127.0.0.1:8000/'}), 'rejected'),
    (httpx.Response(200, content=b'x' * (1024 * 1024 + 1)), '1 MB'),
    (httpx.Response(200, text='<html>'), 'JSON'),
    (httpx.Response(200, json={'results': [], 'unresponsive_engines': [['fixture', 'timeout']]}), 'unavailable'),
])
def test_no_redirect_fallback_or_unbounded_responses(tmp_path, response, message):
    retriever, _, requests = transport(tmp_path, lambda req: response)
    cfg = web_search.search_config({'provider': 'local_searxng'})
    with pytest.raises(WebError, match=message):
        asyncio.run(web_search.search('public topic', retriever, cfg))
    assert len(requests) == 1


def test_local_search_shares_public_request_budget(tmp_path):
    retriever, _, requests = transport(tmp_path, lambda req: httpx.Response(200, json={'results': []}))
    cfg = web_search.search_config({'provider': 'local_searxng'})

    async def run():
        await retriever.raw('https://example.com/')
        for _ in range(HOURLY_LIMIT - 1):
            await web_search.search('public topic', retriever, cfg)
        with pytest.raises(WebError, match='Hourly'):
            await web_search.search('public topic', retriever, cfg)

    asyncio.run(run())
    assert len(requests) == HOURLY_LIMIT and requests[1][0] - requests[0][0] >= 10


def test_stop_during_startup_closes_helper_without_sending_query(tmp_path, monkeypatch):
    local.HOME_FILE.write_text(str(tmp_path), encoding='utf-8')
    starting, closed = asyncio.Event(), asyncio.Event()

    async def wait_ready():
        starting.set()
        await asyncio.Event().wait()

    async def spawn(*args, **kwargs):
        return SimpleNamespace(returncode=None, stdin=SimpleNamespace(close=closed.set),
                               stdout=SimpleNamespace(readline=wait_ready), wait=closed.wait)

    monkeypatch.setattr(asyncio, 'create_subprocess_exec', spawn)
    retriever, _, requests = transport(tmp_path, lambda req: pytest.fail('Stopped search'))

    async def run():
        task = asyncio.create_task(local.search_body('public topic', retriever.access))
        await asyncio.wait_for(starting.wait(), 2)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task
        assert closed.is_set() and not requests and local._child is None
        assert not retriever.access.lock.locked()

    asyncio.run(run())


@pytest.mark.parametrize('ready', [b'ready\r\n', b''])
def test_only_launch_registered_helper_once_and_require_readiness(tmp_path, monkeypatch, ready):
    local.HOME_FILE.write_text(str(tmp_path), encoding='utf-8')
    calls, closed = [], []

    async def spawn(*args, **kwargs):
        assert 'LAW_BRAVE_SEARCH_API_KEY' not in kwargs['env']
        assert str(tmp_path / 'serve_local.py') in args and args[-1] == '--workstation'
        calls.append(args)
        return SimpleNamespace(returncode=None, stdin=SimpleNamespace(close=lambda: closed.append(True)),
                               stdout=SimpleNamespace(readline=lambda: asyncio.sleep(0, ready)),
                               wait=lambda: asyncio.sleep(0))

    monkeypatch.setattr(asyncio, 'create_subprocess_exec', spawn)
    retriever, _, requests = transport(tmp_path, lambda req: httpx.Response(200, json={'results': []}))

    async def run():
        if ready:
            for _ in range(2):
                await local.search_body('public topic', retriever.access)
            assert len(requests) == 2
        else:
            with pytest.raises(WebError, match='could not start'):
                await local.search_body('public topic', retriever.access)
            assert not requests
        await local.close()
        assert local._child is None and len(calls) == len(closed) == 1

    asyncio.run(run())
