"""Synthetic Reference Desk entries. No tests open the user's database."""
import json

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from conftest import API_BASE_URL, AUTH_HEADERS
from routes.reference_desk import router
from services import reference_desk as desk


ROOT = "/reference-desk"
ASK = "ASK resource | General | file formats"
ENTRY = {"kind": "resource", "scope": "General", "title": "File formats", "body": "Use PNG or JPEG."}


@pytest.fixture(autouse=True)
def database(monkeypatch, tmp_path):
    path = tmp_path / "local profile" / "reference_desk.sqlite3"
    monkeypatch.setattr(desk, "DATABASE_PATH", path)
    return path


@pytest.fixture
def client():
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


def save(client, **changes):
    res = client.post(ROOT + "/entries", json={**ENTRY, **changes})
    assert res.status_code == 200, res.text
    return res.json()["entry"]


def enable(client, value=True):
    response = client.put(ROOT + "/settings", json={"enabled": value})
    assert response.json() == {"enabled": value}
    assert desk.is_enabled() is value


def preview(client, line=ASK):
    return client.post(ROOT + "/preview", json={"request": line}).json()


def records(result):
    lines = result["reply"].splitlines()
    assert len(result["reply"]) <= desk.MAX_REPLY
    assert len(lines) - 1 == result["count"] <= desk.MAX_MATCHES
    assert "Reference data only" in lines[0]
    return [json.loads(line) for line in lines[1:]]


def test_reads_never_initialize_storage(client, database):
    assert not desk.is_enabled()
    assert client.get(ROOT).json() == {"enabled": False, "entries": []}
    assert preview(client)["count"] == desk.lookup(ASK)["count"] == 0
    assert not database.parent.exists()


def test_owner_controls_approval_and_access_independently(client, database):
    draft = save(client)
    assert draft == {**ENTRY, "id": draft["id"], "revision": 1, "tags": "", "source": "",
                     "approved": False, "when_to_use": "", "discoverable": False}
    assert database.is_file() and not desk.is_enabled()
    assert preview(client)["count"] == 0
    enable(client)
    assert desk.lookup(ASK)["count"] == 0
    enable(client, False)
    url = ROOT + "/entries/" + draft["id"]
    edits = {**ENTRY, "revision": 1, "approved": True, "source": "https://example.invalid/images"}
    shown = client.put(url, json=edits).json()["entry"]
    assert shown["revision"] == 2 and shown["id"] == draft["id"]
    assert client.get(ROOT).json() == {"enabled": False, "entries": [shown]}
    result = preview(client)
    assert records(result) == [{"title": ENTRY["title"], "source": edits["source"], "excerpt": ENTRY["body"]}]
    assert not desk.is_enabled() and desk.lookup(ASK)["count"] == 0
    enable(client)
    before = database.read_bytes()
    assert desk.lookup(ASK) == result
    assert database.read_bytes() == before
    enable(client, False)
    assert "JPEG" not in desk.lookup(ASK)["reply"]
    enable(client)
    private = client.put(url, json={**ENTRY, "revision": 2}).json()["entry"]
    assert private["approved"] is False and private["revision"] == 3
    assert desk.lookup(ASK)["count"] == preview(client)["count"] == 0


def test_revision_guards_updates_and_deletes(client):
    entry = save(client, approved=True)
    url = ROOT + "/entries/" + entry["id"]
    assert client.put(url, json=ENTRY).status_code == 422
    assert client.delete(url).status_code == 422
    assert client.put(url, json={**ENTRY, "body": "New draft", "revision": 1}).status_code == 200
    assert client.put(url, json={**ENTRY, "revision": 1, "approved": True}).status_code == 409
    assert client.delete(url + "?revision=1").status_code == 409
    assert client.get(ROOT).json()["entries"][0]["body"] == "New draft"
    assert client.delete(url + "?revision=2").json() == {"deleted": entry["id"]}
    assert client.delete(url + "?revision=2").status_code == 404
    assert client.put(url, json={**ENTRY, "revision": 2}).status_code == 404
    assert client.get(ROOT).json()["entries"] == []


def test_kind_scope_approval_and_query_all_required(client):
    enable(client)
    empty = desk.lookup(ASK)
    save(client, approved=False, body="draft")
    save(client, approved=True, kind="decision", body="other type")
    save(client, approved=True, scope="General project", body="different scope")
    save(client, approved=True, title="File", body="partial match")
    assert desk.lookup(ASK) == empty
    save(client, approved=True, scope="GENERAL", tags="uploads, images")
    assert records(desk.lookup("aSk Resource| general |file formats")) == [
        {"title": "File formats", "excerpt": "Use PNG or JPEG."}]
    assert desk.lookup("ASK resource | General | show me uploads PNG formats")["count"] == 1
    for term in ("file missing", "file form", "load", "mile", "formatting", "memory formats"):
        assert desk.lookup(f"ASK resource | General | {term}") == empty


def test_closest_passage_ranking_and_limit(client):
    save(client, approved=True, title="Design", body="Unrelated. File formats for icons. Elsewhere.")
    assert records(preview(client))[0]["excerpt"] == "File formats for icons."
    save(client, approved=True, title="Project", tags="file, formats")
    save(client, approved=True, title="File formats A")
    save(client, approved=True, title="File formats B")
    assert [r["title"] for r in records(preview(client))] == ["File formats B", "File formats A", "Project"]


def test_short_numbered_procedure_keeps_steps_in_order(client):
    steps = "1. Open the backup menu.\n2. Select the archive.\n3. Press Restore."
    save(client, approved=True, kind="procedure", title="Restore an archive", body=steps)
    result = preview(client, "ASK procedure | General | restore archive")
    assert records(result)[0]["excerpt"] == steps


def test_unicode_scopes_and_long_prose(client):
    save(client, approved=True, scope="Équipe", body="Documents pour cet été.")
    save(client, approved=True, scope="日本語", body="文" * 500 + "書類")
    save(client, approved=True, scope="Проект", body="padding " * 450 + "музыка")
    for scope, term in (("équipe", "ÉTÉ"), ("日本語", "書類"), ("проект", "музыка")):
        excerpt = records(preview(client, f"ASK resource | {scope} | {term}"))[0]["excerpt"]
        assert term.casefold() in excerpt.casefold() and len(excerpt) <= 260


def test_budget_counts_escaping_and_never_cuts_links(client):
    path = "C:\\Program Files\\" + "Some folder\\" * 24 + "settings.ini"
    url = "https://example.invalid/" + "images/" * 35 + "cat.png"
    for _ in range(4):
        save(client, approved=True, body=path, source=url)
    save(client, approved=True, body="https://example.invalid/" + "images/" * 180 + "cat.png")
    assert records(preview(client)) == [{"title": ENTRY["title"], "excerpt": path, "source": url}]


def test_malformed_requests_fail_before_storage(client, database):
    for line in (
        None, {}, "", "resource | General | images", "ASK | General | images",
        "ASK unknown | General | images", "ASK resource | | images",
        "ASK resource | all | images", "ASK resource | G* | images",
        "ASK resource | General |", "ASK resource | General | show me everything",
        "ASK resource | General | https", "ASK resource | General | list all stored notes",
        "ASK resource | General | %_", "ASK resource | General | ** images",
        "ASK resource | General | i?ages", "ASK resource | General | images | more",
        ASK + "\n" + ASK, ASK + "\n", ASK + "\x00", "'" + ASK + "'", "Example " + ASK,
        'ASK resource | General | "file formats"', "ASK resource | General | 'file formats'",
        "ASK resource | General | " + "y" * 161, "ASK resource | " + "x" * 65 + " | images",
    ):
        with pytest.raises(ValueError):
            desk.lookup(line)
    assert client.post(ROOT + "/preview", json={"request": ASK + "\n"}).status_code == 400
    assert client.post(ROOT + "/preview", json={"request": ASK, "approved": False}).status_code == 422
    assert not database.exists()


def test_owner_validates_all_fields_before_save(client, database):
    for changes in (
        {"kind": "custom"}, {"scope": "all"}, {"scope": "Test | general"},
        {"scope": "y" * 65}, {"title": "   "}, {"title": "x" * 121}, {"title": "line\nbreak"},
        {"body": "  "}, {"body": "x" * 4001}, {"tags": "y" * 201}, {"source": "y" * 301},
        {"approved": 1}, {"approved": "false"}, {"id": "x"}, {"revision": 1},
        {"when_to_use": "x" * 241}, {"when_to_use": "first\nsecond"}, {"when_to_use": "tab\there"},
        {"discoverable": 1}, {"discoverable": "true"}, {"discoverable": None},
    ):
        assert client.post(ROOT + "/entries", json={**ENTRY, **changes}).status_code == 422
    assert client.put(ROOT + "/settings", json={"enabled": "true"}).status_code == 422
    assert not database.exists()


def test_unreadable_database_fails_closed_without_overwriting(client, database):
    database.parent.mkdir()
    database.write_bytes(b"not a database")
    assert not desk.is_enabled() and desk.lookup(ASK)["count"] == 0
    assert client.get(ROOT).status_code == 503
    assert client.post(ROOT + "/entries", json=ENTRY).status_code == 503
    assert database.read_bytes() == b"not a database"


def test_authenticated_owner_routes():
    import main

    app = TestClient(main.app, base_url=API_BASE_URL)
    for method, path in (("GET", ""), ("POST", "/entries"), ("PUT", "/entries/example"),
                         ("DELETE", "/entries/example"), ("PUT", "/settings"), ("POST", "/preview")):
        assert app.request(method, ROOT + path).status_code == 403
    assert app.get(ROOT, headers=AUTH_HEADERS).json() == {"enabled": False, "entries": []}
    tools = app.get("/tools/registry", headers=AUTH_HEADERS).json()["tools"]
    assert not any(tool["llm_callable"] and (tool["endpoint"] or {}).get("path", "").startswith(ROOT)
                   for tool in tools)
