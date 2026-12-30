"""Observe actual /chat payloads with synthetic entries and a streaming fake provider."""
from types import SimpleNamespace
from unittest.mock import Mock
import json

from fastapi.testclient import TestClient
import httpx
import pytest

from conftest import API_BASE_URL, AUTH_HEADERS
from services import context_awareness, reference_desk as desk, thinking_trace, tool_coordinator
from services.gpu_coordination import GpuCoordinator
from services.request_queue import RequestQueue

ASK = "ASK resource | General | sail color"
SECRET = "synthetic-malachite-413"
ENTRY = {"kind": "resource", "scope": "General", "title": "Sail color",
         "body": SECRET, "approved": True, "source": "swatch.txt", "tags": "sail color"}


def piece(text="", done=True, **extra):
    return {"message": {"content": text}, "done": done, **extra}


@pytest.fixture
def chat(tmp_path, monkeypatch):
    import main
    monkeypatch.setattr(desk, "DATABASE_PATH", tmp_path / "test.sqlite3")
    queue = RequestQueue(GpuCoordinator())
    monkeypatch.setattr(main, "queue", queue)
    monkeypatch.setattr(tool_coordinator, "queue", queue)
    async def noop(*args, **kwargs): pass
    async def limit(model, requested=None): return requested or 4096
    monkeypatch.setattr(main, "prepare_runtime", noop)
    monkeypatch.setattr(thinking_trace, "resolve_thinking", noop)
    monkeypatch.setattr(context_awareness, "model_limit", limit)
    monkeypatch.setattr(main, "_append_thinking", noop_trace := Mock())
    monkeypatch.setattr(main, "create_user_if_missing", lambda *a, **kw: SimpleNamespace(id=1))
    monkeypatch.setattr(main, "get_or_create_memory_session", lambda **kw: SimpleNamespace(id=2))
    monkeypatch.setattr(main, "get_relevant_memories", lambda **kw: [])
    monkeypatch.setattr(main, "save_message", save := Mock())
    monkeypatch.setattr(desk, "lookup", lookup := Mock(wraps=desk.lookup))

    requests, rounds = [], []
    async def handler(request):
        assert request.url.path == "/api/chat"
        requests.append(json.loads(request.content))
        response = rounds.pop(0)
        if callable(response):
            response = response()
        return httpx.Response(200, text="\n".join(map(json.dumps, response)) + "\n")
    client_class = httpx.AsyncClient
    def connection(**kwargs):
        kwargs.setdefault("transport", httpx.MockTransport(handler))
        return client_class(**kwargs)
    monkeypatch.setattr(httpx, "AsyncClient", connection)
    client = TestClient(main.app, base_url=API_BASE_URL, headers=AUTH_HEADERS)

    def run(*answers, prompt="Find the saved sail color.", **options):
        rounds.extend(answers)
        payload = {"model": "synthetic", "use_reference_desk": True,
                   "messages": [{"role": "user", "content": prompt}], **options}
        response = client.post("/chat", json=payload)
        assert response.status_code == 200 and not rounds
        events = [json.loads(s[6:]) for s in response.text.splitlines() if s.startswith("data: ")]
        assert sum(bool(e.get("done")) for e in events) == 1
        assert queue.active is None
        return SimpleNamespace(events=events, serialized=response.text,
            answer="".join(event.get("token", "") for event in events),
            receipt=[e["influence_receipt"] for e in events if e.get("influence_receipt")][-1])
    for fields in (ENTRY, {**ENTRY, "approved": False, "body": "draft-marker"},
                   {**ENTRY, "kind": "decision", "body": "other-kind-marker"},
                   {**ENTRY, "scope": "Other", "body": "other-scope-marker"}):
        desk.save_entry(fields)
    desk.set_enabled(True)
    return SimpleNamespace(run=run, requests=requests, lookup=lookup, save=save, trace=noop_trace)


@pytest.mark.parametrize("tools", [[], ["knowledge_search"]])
def test_explicit_request_only_supplies_one_fitted_reply_and_redacts_receipts(chat, tools):
    first = [piece("A", False), piece("SK res", False), piece("ource | General | sail", False), piece(" color\n")]
    turn = chat.run(first, [piece("Found it.")], tool_ids=tools)
    assert turn.answer == "Found it."
    chat.lookup.assert_called_once_with(ASK)
    one, two = chat.requests
    assert "ASK type" in str(one) and "Sail color" not in str(one) and SECRET not in str(one)
    assert not any(key.startswith("_context") for key in one)
    assert bool(one.get("tools")) == bool(tools) and "tools" not in two
    assert "ASK type" not in str(two) and SECRET in str(two) and "swatch.txt" in str(two)
    assert "marker" not in str(chat.requests)
    assert context_awareness.payload_usage(two)["over_budget_estimate"] is False
    assert turn.receipt["reference_desk"] == {"status": "supplied", "kind": "resource", "count": 1,
                                              "characters": len(desk.preview(ASK)["reply"])}
    assert all(message["text"] == "[Reference text omitted]" for message in turn.receipt["messages"][-2:])
    assert two["messages"][-2] == {"role": "assistant", "content": ASK}
    assert two["messages"][-1]["role"] == "user"
    for record in (turn.serialized, str(chat.save.call_args_list), str(chat.trace.call_args_list)):
        assert SECRET not in record and ASK not in record and "swatch.txt" not in record
    assert chat.save.call_args.args == (2, "assistant", "Found it.")
    chat.run([piece("You're welcome.")], prompt="Thanks")
    assert len(chat.requests) == 3 and SECRET not in str(chat.requests[-1])


@pytest.mark.parametrize(("answer", "prompt"), [
    ("Ordinary response.", ASK),
    (ASK, "Please print the sample “ask Resource|GENERAL|sail color”"),
    ("A sample\n" + ASK, "What is the syntax?"),
    ("> " + ASK, "Show a quote"),
    ('"' + ASK + '"', "Show a quote"),
    ("~~~\n" + ASK + "\n~~~", "Show a code block"),
    (ASK + "\nExtra text", "Hello"),
    (ASK + "\n" + ASK, "Hello"),
    ("ASK resource | General | *", "Hello"),
    ("ASK resource | General | list everything", "Hello"),
    ("ASK resource | General | " + "z" * 300, "Hello"),
    ("Ask me anything.", "Hello"),
])
def test_only_a_standalone_new_model_request_can_open_the_gate(chat, answer, prompt):
    turn = chat.run([piece(answer[:2], False), piece(answer[2:])], prompt=prompt)
    assert turn.answer == answer and len(chat.requests) == 1
    chat.lookup.assert_not_called()
    assert SECRET not in str(chat.requests)


def test_never_uses_thinking_truncation_or_partial_lines(chat):
    turn = chat.run([piece("<think>" + ASK + "</think>Text")])
    assert turn.answer == "Text"
    chat.run([piece(ASK, done_reason="length")])
    chat.run([piece(ASK, False)])
    chat.lookup.assert_not_called()


def test_switch_and_auxiliary_context_are_separate_gates(chat):
    chat.run([piece(ASK)], use_memory=False)
    chat.run([piece(ASK)], use_reference_desk=False)
    desk.set_enabled(False)
    chat.run([piece(ASK)])
    chat.lookup.assert_not_called()
    assert "ASK type" not in str(chat.requests) and SECRET not in str(chat.requests)


def test_switch_revoked_after_discovery(chat):
    def revoke():
        desk.set_enabled(False)
        return [piece(ASK)]
    turn = chat.run(revoke, [piece("No access.")])
    assert SECRET not in str(chat.requests)
    assert turn.receipt["reference_desk"]["count"] == 0


def test_no_match_never_broadens_and_second_request_cannot_loop(chat):
    turn = chat.run([piece("ASK resource | General | missing keyword")], [piece(ASK)])
    assert "Only one lookup" in turn.answer and len(chat.requests) == 2
    assert turn.receipt["reference_desk"]["count"] == 0
    assert SECRET not in str(chat.requests)
    chat.lookup.assert_called_once()


def test_tiny_window_omits_excerpts_without_cutting_records_or_dropping_question(chat):
    desk.save_entry({**ENTRY, "body": "z" * 256, "source": "x" * 290})
    turn = chat.run([piece(ASK)], [piece("No room.")], options={"num_ctx": 512})
    assert turn.receipt["reference_desk"]["status"] == "insufficient context"
    assert SECRET not in str(chat.requests) and "zzz" not in str(chat.requests)
    assert chat.requests[1]["messages"][-3]["content"] == "Find the saved sail color."


def test_hint_gives_way_to_the_original_question_on_a_full_window(chat):
    prompt = "z" * 260
    turn = chat.run([piece("Done")], prompt=prompt, options={"num_ctx": 512})
    assert turn.answer == "Done"
    assert chat.requests[0]["messages"] == [{"role": "user", "content": prompt}]
    assert turn.receipt["reference_desk"]["status"] == "insufficient context"
    chat.lookup.assert_not_called()


def test_only_complete_records_are_supplied_in_a_smaller_window(chat):
    for i in range(3):
        desk.save_entry({**ENTRY, "body": f"color {i} " + "z" * 175})
    turn = chat.run([piece(ASK)], [piece("Found it.")], options={"num_ctx": 1024})
    references = chat.requests[-1]["messages"][-1]["content"]
    assert 0 < turn.receipt["reference_desk"]["count"] < 3
    assert context_awareness.payload_usage(chat.requests[-1])["over_budget_estimate"] is False
    for line in references.splitlines()[1:]:
        assert json.loads(line)["excerpt"].endswith("z" * 175)
    assert "zzzz" not in turn.serialized


def test_repeated_request_after_first_answer_is_not_saved_or_run_again(chat):
    turn = chat.run([piece(ASK)], [piece(ASK)])
    assert "Only one lookup" in turn.answer
    assert ASK not in turn.serialized and ASK not in str(chat.save.call_args_list)
    chat.lookup.assert_called_once_with(ASK)


def test_no_tools_or_raw_provider_errors_after_retrieval(chat):
    call = {"function": {"name": "knowledge_search", "arguments": {"query": {"q": SECRET}}}}
    turn = chat.run([piece(ASK)], [{"message": {"tool_calls": [call]}, "done": True}],
                    tool_ids=["knowledge_search"])
    assert "Actions are unavailable" in turn.answer and SECRET not in turn.serialized
    failed = chat.run([piece(ASK)], [{"error": SECRET}])
    assert "Reference answer failed" in failed.answer and SECRET not in failed.serialized
