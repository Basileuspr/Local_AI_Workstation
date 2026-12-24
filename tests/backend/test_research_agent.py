"""Research integration with isolated evidence, search provider and Coordinator state."""
import asyncio
import json
from urllib.parse import parse_qs, urlsplit

import httpx
import pytest
from fastapi import FastAPI

from routes import coordinator as routes
from services.coordinator import Coordinator
from services.request_queue import queue, TERMINAL
from services.web_research import Research
from services.web_search import search_config
from test_coordinator import sync_test
from test_web_system import document, html, transport

SITE = 'https://field.example.org/'
TEXT = 'The station is powered by solar panels. The sensor is mounted on the north tower of the monitoring station.'


class Pages:
    def __init__(self):
        self.queries, self.reads, self.downloads = [], [], []
        self.file = b'%PDF-sample'

    async def raw(self, url, **kwargs):
        if url.startswith(SITE):
            assert kwargs['boundary'](url) and not kwargs['boundary'](SITE + 'foreign')
            self.downloads.append(url)
            return url, 200, {}, self.file
        query = parse_qs(urlsplit(url).query)['q'][0]
        self.queries.append(query)
        results = [{'title': 'Station', 'url': SITE + str(len(self.queries))},
                   {'title': 'Outside', 'url': 'https://elsewhere.example.org/station'}]
        return url, 200, {}, json.dumps({'results': results}).encode()

    async def robots(self, url, boundary):
        assert boundary(SITE + 'robots.txt')
        return 10, []

    async def retrieve(self, url, **kwargs):
        self.reads.append(url)
        return document(url, TEXT + url[-1], links=[SITE + 'station-link', SITE + 'manual.pdf',
                        SITE + 'other.exe', 'https://elsewhere.example.org/skip.zip'])


class Local(Research):
    def __init__(self, pages):
        super().__init__(pages)
        self.plans, self.prompts = [], []
        self.verify = True

    async def model(self, job, prompt, format, tokens, cancel):
        assert not cancel.is_set()
        self.prompts.append(prompt)
        if 'action' in format['properties']:
            return json.dumps(self.plans.pop(0))
        if 'supported' in format['properties']:
            return json.dumps({'supported': self.verify})
        if 'passages' in format['properties']['paragraphs']['items']['properties']:
            return json.dumps({'paragraphs': [{'text': 'Solar panels power the station.', 'passages': ['S1.1']}]})
        return json.dumps({'paragraphs': [{'text': 'Solar panels power the station.', 'citations': ['S1'],
            'quotes': [{'source': 'S1', 'quote': 'powered by solar panels'}]}]})


def step(*queries, action='search', question=''):
    return {'action': action, 'queries': list(queries), 'question': question, 'preferred': ''}


@pytest.fixture
def owner(tmp_path, monkeypatch):
    monkeypatch.setenv('LAW_WEB_SYSTEM_DIR', str(tmp_path / 'web'))
    search_config({'provider': 'searxng', 'endpoint': 'https://search.example.org/search'})
    value = Coordinator(tmp_path / 'runs', research_adapter=Local(Pages()))
    monkeypatch.setattr(routes, 'manager', lambda: value)
    return value


def start(owner, urls=None, budget=3, **policy):
    return owner.start('research', 'What powers the station?', 'local-model', {
        'urls': urls or [], 'max_pages': budget, 'policy': {'allowed_hosts': ['field.example.org'], **policy}})['id']


async def finish(owner, ident):
    await asyncio.wait_for(owner.tasks[ident], 3)
    return owner.get(ident)


async def pending(owner, ident, kind, previous=None):
    async with asyncio.timeout(2):
        while True:
            row = owner.get(ident)
            item = row.get('pending')
            if item and item['id'] != previous:
                assert item['kind'] == kind
                assert not any(job.status not in TERMINAL and job.kind.startswith('web-research') for job in queue.jobs)
                return item['id']
            assert row['status'] in {'running', 'queued'}
            await asyncio.sleep(.01)


@sync_test
async def test_refinement_has_real_evidence_budget_and_durable_history(owner):
    engine = owner.research
    engine.plans = [step('power source'), step('POWER  SOURCE', 'solar panel'), step(action='finish')]
    ident = start(owner)
    row = await finish(owner, ident)
    assert row['status'] == 'completed'
    assert 'powered by solar panels' in engine.prompts[1]
    assert 'power source' in engine.prompts[1]
    assert engine.retriever.queries == ['power source', 'solar panel']
    assert engine.retriever.reads == [SITE + '1', SITE + '2']
    assert row['progress']['round'] == 3 and row['progress']['pages'] == 2
    assert row['result']['answer'][0]['citations'] == ['S1']
    assert [f['url'] for f in row['result']['files']] == [SITE + 'manual.pdf']
    assert not engine.retriever.downloads and not engine.documents and not owner.agents
    assert [entry['stage'] for entry in row['activity']].count('Captured') == 2
    restored = Coordinator(owner.root)
    assert restored.get(ident)['activity'] == row['activity'] and 'documents' not in row
    assert restored.document(ident, 'S1').text.startswith(TEXT)
    assert not restored.document(ident, 'S1').links


@sync_test
async def test_exact_one_use_reviews_skip_and_clarification(owner):
    owner.research.plans = [step(action='clarify', question='Which station?'), step('weather', 'solar')]
    ident = start(owner, budget=1, searches='ask', pages='ask')
    token = await pending(owner, ident, 'clarify')
    with pytest.raises(ValueError):
        owner.decide(ident, token, True, 'token=private')
    owner.decide(ident, token, True, 'North tower')
    token = await pending(owner, ident, 'search', token)
    assert 'North tower' in owner.research.prompts[1]
    with pytest.raises(ValueError):
        owner.decide(ident, '0' * 32, True, '')
    owner.decide(ident, token, False, '')
    with pytest.raises(ValueError):
        owner.decide(ident, token, True, '')
    token = await pending(owner, ident, 'search', token)
    assert not owner.research.retriever.queries
    owner.decide(ident, token, True, '')
    token = await pending(owner, ident, 'page', token)
    assert not owner.research.retriever.reads
    owner.decide(ident, token, True, '')
    row = await finish(owner, ident)
    assert not row.get('pending') and row['result']['clarification'] == 'North tower'
    assert owner.research.retriever.queries == ['solar'] and owner.research.retriever.reads == [SITE + '1']


@sync_test
async def test_local_search_waits_for_permission_before_starting_service(owner, monkeypatch):
    from services import local_searxng
    calls = []

    async def respond(query, access):
        calls.append(query)
        return json.dumps({'results': [{'url': SITE + '1', 'title': 'Power source'}]}).encode()

    search_config({'provider': 'local_searxng'})
    monkeypatch.setattr(local_searxng, 'search_body', respond)
    monkeypatch.setattr(owner.research.retriever, 'access', object(), raising=False)
    owner.research.plans = [step('wind', 'solar')]
    ident = start(owner, budget=1, searches='ask')
    token = await pending(owner, ident, 'search')
    assert 'Local SearXNG → external search engines' in owner.get(ident)['pending']['value']
    owner.decide(ident, token, False, '')
    token = await pending(owner, ident, 'search', token)
    assert not calls
    owner.decide(ident, token, True, '')
    row = await finish(owner, ident)
    assert calls == ['solar'] and row['status'] == 'completed'
    assert row['result']['answer'][0]['citations'] == ['S1']


@sync_test
async def test_seed_only_and_failed_verification(owner):
    ident = start(owner, [SITE], searches='off', follow_links=False, files='off')
    row = await finish(owner, ident)
    assert row['status'] == 'completed' and not row['result']['files']
    assert not owner.research.retriever.queries and owner.research.retriever.reads == [SITE]
    assert len(owner.research.prompts) == 2
    owner.research.verify = False
    ident = start(owner, [SITE], searches='off', follow_links=False)
    row = await finish(owner, ident)
    assert row['status'] == 'failed' and not row['result'] and not owner.get(ident, private=True)['documents']
    assert [item['stage'] for item in row['activity']].count('Rechecking sources') == 1


@sync_test
async def test_retry_uses_new_verified_draft_without_extra_requests(owner):
    model = owner.research.model
    async def bad_draft(job, prompt, format, tokens, cancel):
        if 'paragraphs' in format['properties'] and 'first draft failed' not in prompt:
            return json.dumps({'paragraphs': [{'text': 'Unsupported claim', 'citations': ['S9'], 'quotes': []}]})
        return await model(job, prompt, format, tokens, cancel)
    owner.research.model = bad_draft
    row = await finish(owner, start(owner, [SITE], searches='off', follow_links=False))
    assert row['status'] == 'completed'
    assert 'Unsupported claim' not in json.dumps(row)
    assert owner.research.retriever.reads == [SITE] and not owner.research.retriever.queries
    assert 'The station is powered by solar panels.' in owner.research.prompts[-1]


@sync_test
async def test_retry_rejects_invented_passage_id(owner):
    model = owner.research.model

    async def invented(job, prompt, format, tokens, cancel):
        if 'paragraphs' in format['properties']:
            return json.dumps({'paragraphs': [{'text': 'Invented fact.', 'passages': ['S1.999']}]})
        return await model(job, prompt, format, tokens, cancel)

    owner.research.model = invented
    row = await finish(owner, start(owner, [SITE], searches='off', follow_links=False))
    assert row['status'] == 'failed' and row['result'] is None
    assert 'Invented fact' not in json.dumps(row)


@sync_test
async def test_deadline_expires_pending_review_without_any_network_request(owner):
    owner.research.plans = [step('station power')]
    ident = start(owner, searches='ask')
    # Accelerate the production deadline after boundary validation.
    owner.agents[ident].policy.minutes = .002
    token = await pending(owner, ident, 'search')
    row = await finish(owner, ident)
    assert 'timed out' in row['error'] and not row.get('pending')
    assert not owner.research.retriever.queries
    with pytest.raises(ValueError):
        owner.decide(ident, token, True, '')


@sync_test
async def test_model_cannot_send_secrets_or_force_extra_rounds(owner):
    owner.research.plans = [step('token=hidden', 'station power'), step('should not run')]
    row = await finish(owner, start(owner, max_rounds=1))
    assert owner.research.retriever.queries == ['station power']
    assert 'hidden' not in json.dumps(row)
    assert row['progress']['round'] == 1


@sync_test
async def test_only_approved_pages_are_read_and_controls_are_run_specific(owner):
    app = FastAPI()
    app.include_router(routes.router)
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://127.0.0.1') as client:
        ident = start(owner, [SITE, SITE + 'manual'], pages='ask', searches='off', follow_links=False)
        token = await pending(owner, ident, 'page')
        path = '/coordinator/runs/' + ident + '/decision'
        body = {'token': token, 'approved': False}
        assert (await client.post(path, json={**body, 'url': SITE})).status_code == 422
        assert (await client.post(path, json={**body, 'approved': 'true'})).status_code == 422
        assert (await client.post(path.replace(ident, 'a' * 32), json=body)).status_code == 409
        assert (await client.post(path, json=body)).status_code == 200
        next_token = await pending(owner, ident, 'page', token)
        assert (await client.post(path, json=body)).status_code == 409
        assert (await client.post(path, json={'token': next_token, 'approved': True})).status_code == 200
        row = await finish(owner, ident)
        assert row['status'] == 'completed'
        assert owner.research.retriever.reads == [SITE + 'manual']


@sync_test
async def test_stop_waiting_active_and_before_start(owner):
    owner.research.plans = [step('station source')]
    ident = start(owner, searches='ask')
    token = await pending(owner, ident, 'search')
    await asyncio.gather(owner.stop(ident), owner.stop(ident))
    assert owner.get(ident)['status'] == 'cancelled' and not owner.get(ident).get('pending')
    with pytest.raises(ValueError):
        owner.decide(ident, token, True, '')
    assert not owner.research.retriever.queries
    began, ended = asyncio.Event(), asyncio.Event()

    async def slow(*args, **kwargs):
        began.set()
        try:
            await asyncio.sleep(60)
        finally:
            ended.set()
    owner.research.retriever.retrieve = slow
    ident = start(owner, [SITE], searches='off')
    await asyncio.wait_for(began.wait(), 2)
    row = await asyncio.wait_for(owner.stop(ident), 2)
    assert ended.is_set() and row['status'] == 'cancelled' and not row['result']
    ident = start(owner)
    assert (await owner.stop(ident))['status'] == 'cancelled'
    assert not owner.busy() and not owner.agents and not owner.research.jobs


@sync_test
async def test_site_boundaries_and_approval_cover_redirects_and_robots(owner, tmp_path):
    def response(req):
        if req.url.path == '/robots.txt':
            return httpx.Response(404)
        if req.url.path == '/outside':
            return httpx.Response(302, headers={'location': 'https://elsewhere.example.org/private'})
        if req.url.path == '/inside':
            return httpx.Response(302, headers={'location': SITE + 'another'})
        return html(TEXT)
    owner.research.retriever, clock, requests = transport(tmp_path, response)
    row = await finish(owner, start(owner, [SITE + 'outside'], searches='off'))
    assert row['status'] == 'failed'
    ident = start(owner, [SITE + 'inside'], searches='off', pages='ask')
    owner.decide(ident, await pending(owner, ident, 'page'), True, '')
    assert (await finish(owner, ident))['status'] == 'failed'
    assert [r.url.path for _, r in requests] == ['/robots.txt', '/outside', '/inside']


@sync_test
async def test_api_permissions_and_reviewed_file_handoff(owner):
    app = FastAPI()
    app.include_router(routes.router)
    payload = {'goal': 'Find a station manual', 'model': 'local', 'harness_id': 'research', 'urls': [SITE]}
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://127.0.0.1') as client:
        for policy in [{'max_rounds': 6}, {'minutes': 0}, {'files': 'auto'}, {'follow_links': 'yes'},
                       {'allowed_hosts': ['127.0.0.1']}, {'arbitrary': 'command'}]:
            assert (await client.post('/coordinator/runs', json={**payload, 'policy': policy})).status_code == 422
        for patch in [{'urls': [SITE + '?token=private']}, {'goal': 'token=private'}, {'policy': {'allowed_hosts': ['other.example.org']}},
                      {'urls': [], 'policy': {'searches': 'off'}}]:
            assert (await client.post('/coordinator/runs', json={**payload, **patch})).status_code == 409
        assert not owner.listing()
        result = await client.post('/coordinator/runs', json={**payload, 'policy': {'searches': 'off', 'follow_links': False}})
        ident = result.json()['id']
        item = (await finish(owner, ident))['result']['files'][0]
        path = '/coordinator/runs/' + ident + '/download'
        for body, code in [({'key': item['key']}, 422), ({'key': 'a' * 64, 'confirmed': True, 'expected_url': item['url']}, 409),
                           ({'key': item['key'], 'expected_url': SITE + 'other.pdf', 'confirmed': True}, 409),
                           ({'key': item['key'], 'url': SITE + 'other.pdf', 'confirmed': True}, 422)]:
            assert (await client.post(path, json=body)).status_code == code
        assert not owner.research.retriever.downloads
        body = {'key': item['key'], 'expected_url': item['url'], 'confirmed': True}
        response = await client.post(path, json=body)
        assert response.content == b'%PDF-sample' and response.headers['content-type'] == 'application/octet-stream'
        assert owner.get(ident)['receipts'][0]['action'] == 'file_retrieved'
        owner.research.retriever.file = b'<html>do not save</html>'
        assert (await client.post(path, json=body)).status_code == 409
        assert not owner.busy()
