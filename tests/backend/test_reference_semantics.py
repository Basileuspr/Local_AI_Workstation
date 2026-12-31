"""Exercise the real metadata filters and embedding client with a local fake."""
import asyncio
from collections import OrderedDict
from contextlib import asynccontextmanager
import json
from types import SimpleNamespace

import httpx
import pytest

from services import reference_desk as desk, reference_semantics as sem, reference_hints
from services.gpu_coordination import GpuCoordinator
from services.request_queue import QueueCancelled, RequestQueue


PROMPT = "Where can I find the corporate emblem?"
ENTRY = dict(title="Brand palette", when_to_use="Choosing colors for our company logo",
             scope="General", tags="tag-marker", kind="decision", approved=True,
             discoverable=True, body="body-marker", source="source-marker")


@pytest.fixture
def host(monkeypatch, tmp_path):
    queue = RequestQueue(GpuCoordinator())
    config = SimpleNamespace(ollama_base_url="http://127.0.0.1:11434", embedding_model="nomic-embed-text",
                             ollama_keep_alive_seconds=30)
    monkeypatch.setattr(desk, "DATABASE_PATH", tmp_path / "desk.sqlite3")
    monkeypatch.setattr(sem, "settings", config)
    monkeypatch.setattr(sem, "queue", queue)
    monkeypatch.setattr(sem, "_vectors", OrderedDict())
    env = SimpleNamespace(queue=queue, config=config, requests=[], batches=[], digest="v1", error=None)
    env.encode = lambda text: [2, 0] if text == PROMPT or text.startswith("Brand") else [0, 1]

    async def handle(request):
        env.requests.append(request.url.path)
        if request.url.path == "/api/tags":
            if getattr(env, "on_inventory", None):
                env.on_inventory()
            return httpx.Response(200, json={"models": [{"name": "nomic-embed-text:latest", "digest": env.digest}]})
        assert request.url.path == "/api/embed"
        payload = json.loads(request.content)
        assert payload["options"]["num_gpu"] == 0 and payload["truncate"] is False
        texts = payload["input"]
        env.batches.append(texts)
        if env.error:
            return await env.error()
        return httpx.Response(200, json={"embeddings": [env.encode(text) for text in texts]})

    @asynccontextmanager
    async def client(*, timeout):
        async with httpx.AsyncClient(transport=httpx.MockTransport(handle), trust_env=False) as transport:
            yield transport

    monkeypatch.setattr(sem.ollama_http, "client", client)
    return env


def compare(prompt=PROMPT, **kwargs):
    return asyncio.run(sem.prepare(prompt, **kwargs))


def save(**changes):
    return desk.save_entry({**ENTRY, **changes})["entry"]


def test_no_embedding_calls_until_a_specific_question_and_eligible_metadata_exist(host):
    assert compare().matching == "skipped" and not desk.DATABASE_PATH.exists()
    save(approved=False)
    save(discoverable=False)
    save(scope="Research")
    save(when_to_use="REQUEST R1")
    assert compare(preview=True).matching == "skipped"
    save()
    assert compare().matching == "skipped"
    desk.set_enabled(True)
    for prompt in ("", "All saved references", "What's the number?", "REQUEST R1", "ASK resource | General | logo",
                   "Use Reference Desk. Request type resource, keywords brand, scope General.", "a" * 8193):
        assert compare(prompt).matching == "skipped"
    assert not host.requests


def test_scores_stay_with_the_prompt_and_revision_and_never_change_direct_ask(host):
    entry = save()
    desk.set_enabled(True)
    evidence = compare()
    assert evidence.matching == "hybrid" and PROMPT not in repr(evidence)
    cards = desk.discover(PROMPT, evidence=evidence)
    assert [c["match"] for c in cards] == ["meaning"]
    assert desk.discover("When is lunch?", evidence=evidence) == []
    assert desk.lookup_selected(cards, "When is lunch?", evidence=evidence)["count"] == 0
    assert desk.lookup_selected(cards, PROMPT, evidence=evidence)["count"] == 1
    assert desk.lookup("ASK decision | General | corporate emblem")["count"] == 0
    desk.save_entry({**ENTRY, "body": "new content"}, entry["id"], 1)
    assert desk.discover(PROMPT, evidence=evidence) == []
    assert desk.lookup_selected(cards, PROMPT, evidence=evidence)["count"] == 0
    assert host.batches == [[PROMPT, ENTRY["title"] + "\n" + ENTRY["when_to_use"]]]


def test_batched_vectors_reused_by_model_and_label_only(host):
    desk.set_enabled(True)
    old = save()
    for i in range(sem.BATCH + 1):
        save(title=f"Unrelated {i}", when_to_use="")
    one = compare()
    assert max(map(len, host.batches)) <= sem.BATCH and len(host.batches) == 2
    assert desk.discover(PROMPT, evidence=one)[0]["title"] == ENTRY["title"]
    assert not any(t in str(host.batches) for t in ("marker", old["id"], "General"))
    compare()
    assert host.batches[-1] == [PROMPT]
    desk.save_entry({**ENTRY, "when_to_use": "New label"}, old["id"], 1)
    compare()
    assert host.batches[-1] == [PROMPT, "Brand palette\nNew label"]
    host.digest = "v2"
    compare()
    assert len(host.batches[-2]) == sem.BATCH
    assert PROMPT not in repr(sem._vectors) and "Brand palette" not in repr(sem._vectors)


def test_top_meaning_only_suggestion_and_keyword_results_share_one_menu(host):
    desk.set_enabled(True)
    save(title="Brand A")
    save(title="Brand B")
    save(title="Corporate emblem guidelines")
    result = reference_hints.preview(PROMPT, compare())
    assert result["matching"] == "hybrid"
    assert [(r["title"], r["match"]) for r in result["suggestions"]] == [
        ("Corporate emblem guidelines", "keywords"), ("Brand B", "meaning")]
    assert result["characters"] <= 760
    assert all("score" not in item for item in result["suggestions"])


def test_borderline_similarity_needs_clear_lead_and_a_minimum_score(host):
    desk.set_enabled(True)
    save()
    host.encode = lambda text: [1, 0] if text == PROMPT else (
        [.56, .8285] if text.startswith("Brand") else [0, 1])
    assert not compare().scores
    save(title="Distant")
    save(title="Irrelevant")
    assert len(compare().scores) == 1
    save(title="Brand near tie")
    assert not compare().scores


@pytest.mark.parametrize("url", ["https://example.invalid", "http://127.0.0.1.example.invalid:11434",
                                 "http://localhost:11434/proxy", "http://[malformed"])
def test_remote_or_invalid_endpoints_receive_nothing(host, url):
    save()
    host.config.ollama_base_url = url
    evidence = compare(preview=True)
    assert evidence.matching == "keywords" and not host.requests and not evidence.scores


def test_missing_or_cloud_model_skips_private_inputs(host):
    save()
    for model in ("missing", "nomic-embed-text:cloud"):
        host.config.embedding_model = model
        assert compare(preview=True).matching == "keywords"
    assert not host.batches


def test_eligibility_is_rechecked_after_provider_inventory_and_between_batches(host):
    desk.set_enabled(True)
    target = save()
    host.on_inventory = lambda: desk.save_entry({**ENTRY, "approved": False}, target["id"], 1)
    assert compare().matching == "skipped"
    assert not host.batches

    host.on_inventory = None
    for i in range(sem.BATCH + 1):
        save(title=f"Label {i}")

    async def disable():
        desk.set_enabled(False)
        return httpx.Response(200, json={"embeddings": [[1, 0]] * sem.BATCH})

    host.error = disable
    assert compare().matching == "skipped"
    assert len(host.batches) == 1


@pytest.mark.parametrize("response", [None, [], [[1, 0]], [[1, 0], [0, 0]], [[1, 0], [1]],
                                      [[1, 0], [True, 0]], [[1, 0], ["bad", 1]], "network", "timeout"])
def test_bad_provider_responses_degrade_to_keyword_matches_and_release_queue(host, monkeypatch, response):
    save()

    async def fail():
        assert host.queue.active.kind == "embedding"
        if response == "network":
            raise httpx.ConnectError("private-marker")
        if response == "timeout":
            await asyncio.sleep(5)
        return httpx.Response(200, json={"embeddings": response})

    if response == "timeout":
        monkeypatch.setattr(sem, "PREVIEW_TIMEOUT", .01)
    host.error = fail
    evidence = compare("Brand palette", preview=True)
    preview = reference_hints.preview("Brand palette", evidence)
    assert preview["matching"] == "keywords" and preview["suggestions"][0]["match"] == "keywords"
    assert not evidence.scores and host.queue.active is None
    assert "private-marker" not in str(host.queue.snapshot()) + str(preview)


def test_preview_respects_busy_queue_and_cancellation(host):
    save()
    other = host.queue.enqueue("chat", "Synthetic")
    assert host.queue.try_start(other)
    assert compare(preview=True).matching == "keywords"
    assert host.queue.active is other and not host.requests
    host.queue.finish(other)

    async def disconnect():
        return True

    with pytest.raises(QueueCancelled):
        compare(preview=True, disconnected=disconnect)
    assert host.queue.active is None and not host.requests
    assert not desk.is_enabled()
