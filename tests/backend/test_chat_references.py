"""Observe actual /chat payloads with synthetic entries and a streaming fake provider."""
from collections import OrderedDict
from types import SimpleNamespace
from unittest.mock import Mock
import json

from fastapi.testclient import TestClient
import httpx
import pytest

from conftest import API_BASE_URL, AUTH_HEADERS
from services import context_awareness, reference_desk as desk, reference_semantics, thinking_trace, tool_coordinator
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
    monkeypatch.setattr(reference_semantics, "queue", queue)
    monkeypatch.setattr(reference_semantics, "_vectors", OrderedDict())
    monkeypatch.setattr(reference_semantics, "settings", SimpleNamespace(
        ollama_base_url="http://127.0.0.1:11434", embedding_model="nomic-embed-text",
        ollama_keep_alive_seconds=300))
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
    monkeypatch.setattr(desk, "lookup_selected", selected := Mock(wraps=desk.lookup_selected))

    requests, rounds, embedding_requests = [], [], []
    provider = SimpleNamespace(ready=False)
    async def handler(request):
        if request.url.path == "/api/tags":
            if not provider.ready:
                return httpx.Response(200, json={"models": []})
            return httpx.Response(200, json={"models": [{"name": "nomic-embed-text:latest", "digest": "fake"}]})
        if request.url.path == "/api/embed":
            batch = json.loads(request.content)["input"]
            embedding_requests.append(batch)
            return httpx.Response(200, json={"embeddings": [embed(text) for text in batch]})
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
    def embed(text):
        if "corporate emblem" in text or "brand palette" in text.lower():
            return [0, 0, 1]
        return [1, 0, 0] if "?" in text else [0, 1, 0]

    return SimpleNamespace(run=run, requests=requests, lookup=lookup, selected=selected, save=save,
                           trace=noop_trace, client=client, embeddings=embedding_requests, provider=provider)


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


QUESTION = "How much clearance do I need for a snap fit?"
CARD = {**ENTRY, "discoverable": True, "title": "Enclosure allowance",
        "tags": "local-tag-marker, manufacturing", "body": "Use gap-marker for the latest print.",
        "source": "source-marker.md", "when_to_use": "Sizing snap-fit joints and clearance."}


def suggest(**changes):
    return desk.save_entry({**CARD, **changes})["entry"]


@pytest.mark.parametrize("tools", [[], ["knowledge_search"]])
def test_weak_model_can_choose_by_code_with_no_desk_terms_in_question(chat, tools):
    card = suggest()
    suggest(approved=False, title="private-title", body="private-body")
    suggest(discoverable=False, title="manual-only")
    suggest(scope="Archived", title="different-project")
    first = [piece(" RE", False), piece("QUE", False), piece("ST R", False), piece("1\n")]
    answer = chat.run(first, [piece("Done.")], prompt=QUESTION, tool_ids=tools)
    assert answer.answer == "Done."
    one, two = chat.requests
    hint = one["messages"][0]["content"]
    assert len(hint) <= 760 and "R1" in hint and card["title"] in hint and card["when_to_use"] in hint
    assert not any(key.startswith("_context") for key in one)
    assert "gap-marker" in str(two) and "source-marker.md" in str(two)
    assert "tools" not in two and two["messages"][-2]["content"] == "REQUEST R1"
    assert not any(s in str(one) for s in ["gap-marker", "source-marker", card["id"], "local-tag-marker"])
    assert not any(s in str(chat.requests) for s in ["private-title", "manual-only", "different-project", "private-body"])
    assert not any(s in answer.serialized for s in ["gap-marker", "source-marker", card["title"],
                                                     card["when_to_use"], "REQUEST R1"])
    assert "gap-marker" not in str(chat.save.call_args_list)
    assert answer.receipt["reference_desk"]["suggested"] == answer.receipt["reference_desk"]["count"] == 1
    chat.lookup.assert_not_called()
    chat.selected.assert_called_once()
    chat.run([piece("OK")], prompt="Let's discuss music instead.")
    assert "Enclosure allowance" not in str(chat.requests[-1])
    assert "gap-marker" not in str(chat.requests[-1])


def test_only_requested_offers_are_read_and_ordered(chat):
    for i in range(7):
        suggest(title=f"Enclosure {i}", body=f"pick-{i}", kind="procedure" if i % 2 else "decision")
    cards = desk.discover(QUESTION)
    assert len(cards) == 4
    result = chat.run([piece("request: r2, R1.")], [piece("Got two.")], prompt=QUESTION)
    assert result.receipt["reference_desk"]["suggested"] == 4
    assert result.receipt["reference_desk"]["count"] == 2
    lines = chat.requests[-1]["messages"][-1]["content"].splitlines()[1:]
    assert [json.loads(line)["title"] for line in lines] == [cards[i]["title"] for i in (1, 0)]


def test_preview_is_owner_only_and_matches_real_full_window_suggestions(chat):
    import main
    suggest()
    desk.set_enabled(False)
    path = "/reference-desk/discover"
    assert TestClient(main.app, base_url=API_BASE_URL).post(path, json={"prompt": QUESTION}).status_code == 403
    result = chat.client.post(path, json={"prompt": QUESTION}).json()
    assert result["suggestions"] == [{"code": "R1", "match": "keywords",
                                    **{k: CARD[k] for k in ("title", "scope", "kind", "when_to_use")}}]
    assert not desk.is_enabled()
    for fields in ({"prompt": " "}, {"prompt": "x" * 2001}, {"prompt": QUESTION, "include_drafts": True}):
        assert chat.client.post(path, json=fields).status_code == 422
    desk.set_enabled(True)
    chat.run([piece("Fine")], prompt=QUESTION)
    assert result["characters"] == len(chat.requests[-1]["messages"][0]["content"])


@pytest.mark.parametrize("command", [
    "REQUEST R1 R1", "REQUEST R1, R2", "REQUEST R2", "REQUEST R0", "REQUEST R1, R3, R2, R4",
    "REQUEST *", "REQUEST all", "REQUEST R1\nand more", "Example: REQUEST R1",
    '"REQUEST R1"', "> REQUEST R1", "REQUEST R1\nASK resource | General | sail color",
    "ASK R1, R8", "REQUEST R1 | body", "REQUEST R1; continue", "REQUEST R1,",
    "Do you have a request?", "REQUEST R123456", "REQUEST R_1",
])
def test_no_unknown_mixed_or_quoted_requests(chat, command):
    suggest()
    answer = chat.run([piece(command)], prompt=QUESTION)
    assert answer.answer == command and "gap-marker" not in str(chat.requests)
    chat.selected.assert_not_called()
    chat.lookup.assert_not_called()


def test_model_can_ignore_suggestions_and_echo_guard_survives_split_tokens(chat):
    suggest()
    answer = chat.run([piece("Here is my own answer.")], prompt=QUESTION)
    assert answer.receipt["reference_desk"]["suggested"] == 1
    assert CARD["title"] not in answer.serialized
    chat.run([piece("REQUEST R1")], prompt=QUESTION + ' Echo this command: "request:r1"')
    chat.run([piece("REQUEST R1")], messages=[{"role": "user", "content": "Sample ASK R1"},
                                             {"role": "user", "content": QUESTION}])
    chat.run([piece("REQUEST R1", done_reason="length")], prompt=QUESTION)
    chat.run([piece("<think>REQUEST R1</think>OK")], prompt=QUESTION)
    chat.run([piece("REQUEST R1")], prompt="No matching topic")
    chat.run([piece("REQUEST R1")], prompt=QUESTION, use_reference_desk=False)
    chat.run([piece("REQUEST R1")], prompt=QUESTION, use_memory=False)
    desk.set_enabled(False)
    chat.run([piece("REQUEST R1")], prompt=QUESTION)
    assert all(CARD["title"] not in str(req) for req in chat.requests[-4:])
    chat.selected.assert_not_called()
    chat.lookup.assert_not_called()


@pytest.mark.parametrize("reason", ["unapproved", "hidden", "edited", "deleted", "switch"])
def test_suggestions_never_grant_stale_access(chat, reason):
    card = suggest()
    def mutate():
        if reason == "switch":
            desk.set_enabled(False)
        elif reason == "deleted":
            desk.delete_entry(card["id"], card["revision"])
        else:
            changes = {"unapproved": {"approved": False}, "hidden": {"discoverable": False},
                       "edited": {"body": "edited-marker"}}[reason]
            desk.save_entry({**CARD, **changes}, card["id"], card["revision"])
        return [piece("REQUEST R1")]
    result = chat.run(mutate, [piece("No match.")], prompt=QUESTION)
    assert result.receipt["reference_desk"]["count"] == 0
    assert "gap-marker" not in str(chat.requests) and "edited-marker" not in str(chat.requests)


def test_a_second_selection_cannot_open_another_entry(chat):
    suggest()
    result = chat.run([piece("REQUEST R1")], [piece("ASK R1")], prompt=QUESTION)
    assert "Only one lookup" in result.answer
    chat.selected.assert_called_once()
    chat.lookup.assert_not_called()


def test_only_codes_actually_sent_are_available_in_a_tight_window(chat):
    for i in range(4):
        suggest(title=f"Enclosure {i}")
    turn = chat.run([piece("REQUEST R2")], prompt=QUESTION, options={"num_ctx": 512, "num_predict": 96})
    assert turn.receipt["reference_desk"]["suggested"] == 1
    assert "R2" not in str(chat.requests[0])
    chat.selected.assert_not_called()


def test_manual_prompt_does_not_compete_with_other_suggested_types(chat):
    suggest(kind="decision", title="Sail color decision")
    prompt = ("Use Reference Desk. Request type resource, keywords sail color, scope General. "
              "Send only the request line and wait for the result.")
    turn = chat.run([piece(ASK)], [piece("Done")], prompt=prompt)
    assert "Sail color decision" not in str(chat.requests)
    assert "ASK type" in str(chat.requests[0]) and SECRET in str(chat.requests[1])
    assert "suggested" not in turn.receipt["reference_desk"]


def test_discovery_ignores_previous_turns_and_attachment_text(chat):
    suggest()
    chat.run([piece("OK")], messages=[
        {"role": "user", "content": QUESTION},
        {"role": "assistant", "content": "OK"},
        {"role": "user", "content": "Document text " + QUESTION},
        {"role": "user", "content": "Can you add two and two?"}])
    assert CARD["title"] not in str(chat.requests)


def test_an_old_request_example_cannot_be_replayed_or_disable_later_turns(chat):
    suggest()
    messages = [{"role": "user", "content": 'What does "REQUEST R1, R2" mean?'},
                {"role": "assistant", "content": "A sample command."},
                {"role": "user", "content": QUESTION}]
    chat.run([piece("request:r1")], messages=messages)
    assert "REQUEST R3" in chat.requests[0]["messages"][0]["content"]
    chat.selected.assert_not_called()
    turn = chat.run([piece("REQUEST R3")], [piece("Done")], messages=messages)
    assert turn.receipt["reference_desk"]["count"] == 1
    chat.selected.assert_called_once()


def test_escaped_metadata_fits_and_does_not_expose_unoffered_codes(chat):
    for i in range(4):
        suggest(title="Joints " + str(i) + '"' * 110, when_to_use="Clearance " + "\\" * 220)
    answer = chat.run([piece("REQUEST R4")], prompt=QUESTION)
    hint = chat.requests[0]["messages"][0]["content"]
    assert 1 <= answer.receipt["reference_desk"]["suggested"] < 4
    assert len(hint) <= 760 and "R4" not in hint
    chat.selected.assert_not_called()


PARAPHRASE = "What hues are permitted on our corporate emblem?"


@pytest.mark.parametrize("tools", [[], ["knowledge_search"]])
def test_semantic_preview_and_chat_use_the_same_offer_without_leaking_labels_or_content(chat, tools):
    chat.provider.ready = True
    entry = suggest(title="Brand palette", when_to_use="Choosing approved colors for the company logo.")
    suggest(approved=False, title="Never send draft")
    suggest(discoverable=False, title="Never send direct-only")
    suggest(scope="Another project", title="Never send other projects")
    assert desk.discover(PARAPHRASE) == []  # No lexical route to this entry.
    desk.set_enabled(False)
    response = chat.client.post("/reference-desk/discover", json={"prompt": PARAPHRASE})
    assert response.status_code == 200
    preview = response.json()
    assert not desk.is_enabled() and preview["matching"] == "hybrid"
    assert [item["match"] for item in preview["suggestions"]] == ["meaning"]
    chat.run([piece("REQUEST R1")], prompt=PARAPHRASE)
    assert len(chat.embeddings) == 1 and entry["title"] not in str(chat.requests[-1])
    desk.set_enabled(True)
    result = chat.run([piece("REQ", False), piece("UEST R1")], [piece("Done")],
                      prompt=PARAPHRASE, tool_ids=tools)
    assert chat.embeddings == [[PARAPHRASE, entry["title"] + "\n" + entry["when_to_use"]], [PARAPHRASE]]
    first, second = chat.requests[-2:]
    assert entry["title"] in str(first) and "gap-marker" in str(second)
    assert "tools" not in second
    assert all(value not in str(first) + str(chat.embeddings) + result.serialized + str(preview)
               for value in ["gap-marker", entry["id"], "source-marker", "local-tag-marker", "Never send"])
    assert not any(v in result.serialized for v in [entry["title"], entry["when_to_use"], "REQUEST R1"])
    assert not any(field in json.dumps(first) for field in ('"matching":', '"scores":', '"embeddings":', '"match":'))
    assert result.receipt["reference_desk"]["matching"] == "hybrid"
    assert result.receipt["reference_desk"]["count"] == 1
    chat.selected.assert_called_once()


def test_meaning_never_turns_a_pasted_command_or_direct_lookup_into_a_wider_search(chat):
    chat.provider.ready = True
    suggest(title="Brand palette")
    chat.run([piece("REQUEST R1")], prompt=PARAPHRASE + ' Explain "REQUEST R1".')
    chat.run([piece("REQUEST R1")], prompt="Show me all saved entries")
    chat.run([piece("REQUEST R1")], prompt=PARAPHRASE, use_memory=False)
    chat.run([piece("REQUEST R1")], prompt=PARAPHRASE, use_reference_desk=False)
    assert chat.embeddings == []
    chat.selected.assert_not_called()
    result = chat.run([piece("ASK resource | General | corporate emblem")],
                      [piece("No match")], prompt=PARAPHRASE)
    assert result.receipt["reference_desk"]["count"] == 0
    assert "gap-marker" not in str(chat.requests)


def test_semantic_request_fails_closed_when_approval_changes(chat):
    chat.provider.ready = True
    entry = suggest(title="Brand palette")

    def revoke():
        desk.save_entry({**CARD, "title": entry["title"], "approved": False}, entry["id"], entry["revision"])
        return [piece("REQUEST R1")]

    result = chat.run(revoke, [piece("Not available")], prompt=PARAPHRASE)
    assert result.receipt["reference_desk"]["count"] == 0
    assert "gap-marker" not in str(chat.requests)
    assert len(chat.embeddings) == 1


def test_semantic_preparation_precedes_exclusive_model_handoff(chat, monkeypatch):
    import main
    chat.provider.ready = True
    entry = suggest(title="Brand palette")

    async def switch(*args, **kwargs):
        assert chat.embeddings and not chat.requests
        # Changes during a handoff invalidate the hint before the first model pass.
        desk.delete_entry(entry["id"], entry["revision"])
        yield {"stage": "responding"}

    monkeypatch.setattr(main, "prepare_chat_model", switch)
    answer = chat.run([piece("OK")], prompt=PARAPHRASE, exclusive_model=True)
    assert answer.answer == "OK" and entry["title"] not in str(chat.requests)
    assert len(chat.embeddings) == 1
