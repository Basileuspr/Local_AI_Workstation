"""Owner operations only. Chat calls the gated service directly, never these routes."""

import sqlite3

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator
from starlette.concurrency import run_in_threadpool

from services import reference_desk as desk, reference_hints, reference_semantics
from services.request_queue import QueueCancelled

router = APIRouter(prefix="/reference-desk", tags=["reference-desk"])
_MAX_REVISION = 2**53 - 1


class _Request(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Entry(_Request):
    kind: desk.Kind
    scope: str = Field(min_length=1, max_length=desk.MAX_SCOPE)
    title: str = Field(min_length=1, max_length=120)
    body: str = Field(min_length=1, max_length=4000)
    tags: str = Field(default="", max_length=200)
    source: str = Field(default="", max_length=300)
    when_to_use: str = Field(default="", max_length=240)
    discoverable: bool = False
    approved: bool = False

    @field_validator("scope")
    @classmethod
    def valid_scope(cls, value):
        return desk.validate_scope(value)

    @field_validator("title", "tags", "source", "when_to_use")
    @classmethod
    def single_line(cls, value):
        if not value.isprintable():
            raise ValueError("Use a single line.")
        return value.strip()

    @field_validator("title", "body")
    @classmethod
    def has_content(cls, value):
        if not value.strip() or "\x00" in value:
            raise ValueError("Enter text for this field.")
        return value.strip()


class EditEntry(Entry):
    revision: int = Field(ge=1, le=_MAX_REVISION)


class Access(_Request):
    enabled: bool


class Preview(_Request):
    request: str = Field(min_length=1, max_length=desk.MAX_REQUEST)


class Discover(_Request):
    prompt: str = Field(min_length=1, max_length=2000, pattern=r"\S")


def _call(action, *args):
    try:
        return action(*args)
    except desk.EntryConflict as exc:
        raise HTTPException(409, str(exc)) from exc
    except LookupError as exc:
        raise HTTPException(404, str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
    except (sqlite3.Error, OSError) as exc:
        raise HTTPException(503, "Reference Desk storage is unavailable.") from exc


@router.get("")
def listing():
    return _call(desk.listing)


@router.post("/entries")
def create(entry: Entry):
    return _call(desk.save_entry, entry.model_dump())


@router.put("/entries/{entry_id}")
def edit(entry_id: str, entry: EditEntry):
    return _call(desk.save_entry, entry.model_dump(exclude={"revision"}), entry_id, entry.revision)


@router.delete("/entries/{entry_id}")
def delete(entry_id: str, revision: int = Query(..., ge=1, le=_MAX_REVISION)):
    return _call(desk.delete_entry, entry_id, revision)


@router.put("/settings")
def settings(access: Access):
    return _call(desk.set_enabled, access.enabled)


@router.post("/preview")
def preview(value: Preview):
    """Preview approved matches as the owner, including while model access is off."""
    return _call(desk.preview, value.request)


@router.post("/discover")
async def discover(value: Discover, request: Request):
    """Owner preview only. Request codes have no meaning outside a Chat turn."""
    try:
        evidence = await reference_semantics.prepare(
            value.prompt, preview=True, disconnected=request.is_disconnected)
    except QueueCancelled as exc:
        raise HTTPException(499, "Reference preview cancelled.") from exc
    return await run_in_threadpool(_call, reference_hints.preview, value.prompt, evidence)
