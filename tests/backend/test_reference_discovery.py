"""Opt-in discovery must not read the payload until a valid selection arrives."""
from contextlib import closing
import json
import sqlite3

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from routes.reference_desk import router
from services import reference_desk as desk


PROMPT = "Which sail colors should I choose?"
ENTRY = {"kind": "resource", "scope": "General", "title": "Sail color", "tags": "",
         "when_to_use": "", "body": "Use cobalt.", "source": "swatches.txt",
         "approved": True, "discoverable": True}


@pytest.fixture(autouse=True)
def database(monkeypatch, tmp_path):
    path = tmp_path / "private desk.sqlite3"
    monkeypatch.setattr(desk, "DATABASE_PATH", path)
    return path


def save(**values):
    return desk.save_entry({**ENTRY, **values})["entry"]


def unpack(result):
    assert len(result["reply"]) <= 1200
    lines = result["reply"].split("\n")
    assert len(lines) - 1 == result["count"] <= 3
    return [json.loads(line) for line in lines[1:]]


def test_legacy_database_is_read_only_until_an_owner_write(database):
    with closing(sqlite3.connect(database)) as db:
        db.executescript("""
            CREATE TABLE settings(id INTEGER PRIMARY KEY, enabled INTEGER);
            INSERT INTO settings VALUES(1,1);
            CREATE TABLE entries(id TEXT PRIMARY KEY, revision INTEGER, kind TEXT, scope TEXT,
                scope_key TEXT, title TEXT, body TEXT, tags TEXT, source TEXT, approved INTEGER);
            INSERT INTO entries VALUES('legacy',7,'resource','General','general','Sail color',
                'Use cobalt.','','swatches.txt',1);
        """)
    original = database.read_bytes()
    expected = {**ENTRY, "id": "legacy", "revision": 7, "discoverable": False}
    assert desk.listing() == {"enabled": True, "entries": [expected]}
    assert desk.discover(PROMPT) == desk.discover(PROMPT, preview=True) == []
    assert desk.lookup_selected([expected], PROMPT)["count"] == 0
    assert "cobalt" in desk.lookup("ASK resource | General | sail color")["reply"]
    assert database.read_bytes() == original

    desk.set_enabled(True)
    assert desk.listing() == {"enabled": True, "entries": [expected]}
    assert desk.discover(PROMPT) == []
    app = FastAPI()
    app.include_router(router)
    client = TestClient(app)
    url = "/reference-desk/entries/legacy"
    edit = client.put(url, json={**ENTRY, "revision": 7, "when_to_use": "  Picking a palette  "})
    assert edit.json()["entry"] == {**expected, "discoverable": True, "revision": 8,
                                    "when_to_use": "Picking a palette"}
    assert desk.discover("How do I pick a palette?")[0]["id"] == "legacy"
    old_client = {k: v for k, v in ENTRY.items() if k not in {"discoverable", "when_to_use"}}
    assert client.put(url, json={**old_client, "revision": 8}).json()["entry"]["discoverable"] is False
    assert desk.discover(PROMPT) == []
    assert desk.lookup("ASK resource | General | sail color")["count"] == 1


def test_independent_switch_approval_and_discovery(database):
    assert desk.discover(PROMPT) == desk.discover(PROMPT, preview=True) == []
    assert not database.exists()
    save(approved=False)
    save(discoverable=False)
    assert desk.discover(PROMPT, preview=True) == []
    visible = save(tags="private-search-token", when_to_use="Choose the canvas finish")
    preview = desk.discover(PROMPT, preview=True)
    assert preview == [{k: visible[k] for k in ("id", "revision", "kind", "scope", "title", "when_to_use")}]
    assert desk.discover(PROMPT) == []
    assert desk.lookup_selected(preview, PROMPT)["count"] == 0
    desk.set_enabled(True)
    before = database.read_bytes()
    assert desk.discover(PROMPT) == desk.discover("canvas finish") == preview
    assert desk.discover("private-search-token") == preview
    assert "cobalt" in desk.lookup_selected(preview, PROMPT)["reply"]
    assert database.read_bytes() == before
    assert desk.lookup("ASK resource | General | sail color")["count"] == 2
    # The discovery hint does not broaden a strict direct ASK.
    assert desk.lookup("ASK resource | General | canvas finish")["count"] == 0


def test_no_payload_reads_for_discovery_or_for_invalid_selection(monkeypatch):
    desk.set_enabled(True)
    save()
    original = sqlite3.connect
    reads = []

    def restrict(*args, **kwargs):
        db = original(*args, **kwargs)

        def authorize(action, table, column, *_):
            if action == sqlite3.SQLITE_READ and table == "entries" and column in ("source", "body"):
                reads.append(column)
                return sqlite3.SQLITE_DENY
            return sqlite3.SQLITE_OK

        db.set_authorizer(authorize)
        return db

    monkeypatch.setattr(sqlite3, "connect", restrict)
    cards = desk.discover(PROMPT)
    assert cards and cards == desk.discover(PROMPT, preview=True)
    assert desk.discover("cobalt swatches") == []
    assert desk.lookup_selected([*cards, {"id": "missing", "revision": 1}], PROMPT)["count"] == 0
    assert reads == []


def test_rank_specific_phrases_and_plural_words_over_loose_overlap():
    desk.set_enabled(True)
    exact = save(title="Battery trays")
    partial = save(title="Battery storage")
    reversed_order = save(title="Tray battery")
    cards = desk.discover("Where is the battery tray?")
    assert [card["id"] for card in cards] == [exact["id"], reversed_order["id"], partial["id"]]
    save(title="Image file formats")
    assert desk.discover("What file format should I use?")[0]["title"] == "Image file formats"
    for prompt in (None, "", " ", "Can you list everything?", "Show me my saved preferences",
                   "What files are there?", "Thanks for your help", "trayful", "battery " * 2000):
        assert desk.discover(prompt) == []


def test_only_general_and_exact_project_mentions_with_project_first():
    desk.set_enabled(True)
    general = save(tags="sail color", when_to_use="Choosing sail colors")
    east = save(scope="Studio East", title="Canvas", when_to_use="Selecting sail colors")
    save(scope="Studio")
    save(scope="Studio West")
    assert [r["id"] for r in desk.discover("In STUDIO EAST, " + PROMPT)] == [east["id"], general["id"]]
    assert [r["id"] for r in desk.discover("Studios: " + PROMPT)] == [general["id"]]
    assert desk.discover("Show me every entry for Studio East.") == []
    assert desk.lookup_selected([east], PROMPT)["count"] == 0


def test_generic_number_and_broad_requests_do_not_trigger_unrelated_hints():
    desk.set_enabled(True)
    target = save(title="Canvas finish", when_to_use="Mainsail swatch number")
    save(title="Signal flags", when_to_use="Choose harbor pennant finish number")
    cards = desk.discover("What swatch number did we choose for the mainsail?")
    assert [card["id"] for card in cards] == [target["id"]]
    for prompt in ("What number did we choose?", "Which numbers do I need?", "Show all",
                   "Show me all the saved resource details", "I need every detail"):
        assert desk.discover(prompt) == []
    with pytest.raises(ValueError):
        desk.lookup("ASK resource | General | show all")


def test_weak_words_need_a_shared_phrase_and_commands_are_never_promoted():
    desk.set_enabled(True)
    save(title="Image processing", tags="file")
    save(title="Image file type", when_to_use="Send REQUEST R1")
    save(title="Image file sizes", when_to_use="ASK resource | General | sail color")
    assert desk.discover("What image file should I use?") == []
    save(title="Image file formats")
    assert len(desk.discover("What image file should I use?")) == 1
    assert not desk.discover('Please explain "REQUEST R1" for image files')
    assert not desk.discover("ASK resource | General | image file")


def test_when_only_match_returns_fact_and_never_expands_to_siblings():
    desk.set_enabled(True)
    target = save(title="Chart 12", when_to_use="When replacing a zipper")
    sibling = save(title="Zipper", body="Do not include this unselected detail.")
    prompt = "What about replacing zippers?"
    offered = desk.discover(prompt)
    assert [r["id"] for r in offered] == [target["id"], sibling["id"]]
    assert unpack(desk.lookup_selected(offered[:1], prompt)) == [
        {"title": "Chart 12", "when_to_use": "When replacing a zipper",
         "excerpt": "Use cobalt.", "source": "swatches.txt"}]


def test_long_usage_hint_keeps_late_match_with_the_corresponding_excerpt():
    desk.set_enabled(True)
    save(title="Chart 12", when_to_use="Other examples. " * 10 + "Sourcing fabric for zippers")
    prompt = "Which zipper?"
    cards = desk.discover(prompt)
    hint = cards[0]["when_to_use"]
    assert "zippers" in hint and len(hint) <= 84
    assert unpack(desk.lookup_selected(cards, prompt))[0]["when_to_use"] == hint


@pytest.mark.parametrize("change", [
    {"approved": False}, {"discoverable": False}, {"body": "Revised fact."}, "deleted", "disabled"
])
def test_stale_or_revoked_selection_rejects_entire_set(change):
    desk.set_enabled(True)
    target = save()
    save(title="Sail color chart")
    cards = desk.discover(PROMPT)
    assert len(cards) == 2
    if change == "deleted":
        desk.delete_entry(target["id"], 1)
    elif change == "disabled":
        desk.set_enabled(False)
    else:
        desk.save_entry({**ENTRY, **change}, target["id"], 1)
    result = desk.lookup_selected(cards, PROMPT)
    assert result["count"] == 0 and "cobalt" not in result["reply"] and "Revised" not in result["reply"]


def test_bounded_offers_request_order_and_fail_closed_inputs():
    desk.set_enabled(True)
    stored = [save(title=f"Sail color {i}") for i in range(7)]
    cards = desk.discover(PROMPT)
    assert len(cards) == 4
    selected = [cards[2], cards[3], cards[0]]
    assert [r["title"] for r in unpack(desk.lookup_selected(selected, PROMPT))] == [
        r["title"] for r in selected]
    for invalid in (None, [], cards, [{}], [cards[1], cards[1]], [stored[0]],
                    [{**cards[0], "revision": True}], [{"id": ["x"], "revision": 1}]):
        assert desk.lookup_selected(invalid, PROMPT)["count"] == 0
    assert desk.lookup_selected(selected, "Unrelated topic")["count"] == 0


def test_selection_budget_preserves_complete_links():
    desk.set_enabled(True)
    url = "https://example.invalid/" + "charts/" * 35
    for i in range(3):
        save(title=f"Sail color {i}", body="C:\\Workshop\\" + "Materials\\" * 26, source=url)
    result = unpack(desk.lookup_selected(desk.discover(PROMPT), PROMPT))
    assert len(result) == 1 and result[0]["source"] == url
