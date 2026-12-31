"""Optional, local-only meaning matches for Reference Desk discovery.

Only the current question and approved, suggestible labels can reach /api/embed.
No conversation, answers, library IDs or vectors belong in model hints or logs.
"""
import asyncio
from array import array
from collections import OrderedDict
import hashlib
import heapq
import math
import threading

import httpx

from config import settings
from services import ollama_http, reference_desk
from services.chat_model_runtime import canonical_model
from services.reference_discovery import Evidence
from services.request_queue import queue, QueueCancelled


BATCH = 16
CACHE_SIZE = 2048
CHAT_TIMEOUT = 4.0
PREVIEW_TIMEOUT = 8.0
# Local Nomic calibration. A borderline match needs a clear lead over
# alternatives. On a tiny desk, there may be no meaningful runner-up.
MIN_SIMILARITY = 0.58
CLEAR_LEAD = 0.08
MIN_WITH_LEAD = 0.55
# Bounded process memory only. Key by model weights and label content, never by
# a reusable row number. A new question is always embedded and never cached.
_vectors = OrderedDict()
_lock = threading.Lock()


def _local_url():
    url = httpx.URL(settings.ollama_base_url)
    if (url.scheme in ("http", "https") and url.host in ("localhost", "127.0.0.1", "::1")
            and not url.userinfo and not url.query and not url.fragment and url.path == "/"):
        return str(url).rstrip("/")
    return None


async def _installed(client, base, model):
    """Check availability without sending private data or pulling a model."""
    result = await client.get(f"{base}/api/tags")
    result.raise_for_status()
    for item in result.json()["models"]:
        name = item.get("name") or item.get("model")
        if name and canonical_model(name) == canonical_model(model):
            if item.get("remote_model") or item.get("remote_host") or "cloud" in name.casefold():
                break
            digest = item.get("digest")
            if isinstance(digest, str) and digest:
                return digest
    raise ValueError("Local embedding model unavailable")


def _unit(vector):
    if (not isinstance(vector, list) or not 1 <= len(vector) <= 8192
            or not all(type(v) in (int, float) and math.isfinite(v) for v in vector)):
        raise ValueError("Invalid embedding")
    norm = math.hypot(*vector)
    if not norm or not math.isfinite(norm):
        raise ValueError("Invalid norm")
    return array("f", (v / norm for v in vector))


async def _batch(client, base, model, texts):
    result = await client.post(f"{base}/api/embed", json={
        "model": model, "input": texts, "truncate": False,
        "options": {"num_gpu": 0, "num_thread": 4},
        "keep_alive": settings.ollama_keep_alive_seconds,
    })
    result.raise_for_status()
    values = result.json()["embeddings"]
    if not isinstance(values, list) or len(values) != len(texts):
        raise ValueError("Incomplete embedding batch")
    return [_unit(v) for v in values]


def _select(prompt, labels, vectors):
    query = vectors[0]
    if any(len(v) != len(query) for v in vectors):
        raise ValueError("Inconsistent embedding dimensions")
    ranked = {}
    for (key, rev, *_), vector in zip(labels, vectors[1:]):
        ranked[key, rev] = sum(x * y for x, y in zip(query, vector))
    cutoff = MIN_SIMILARITY
    if len(ranked) >= 3:
        first, second = heapq.nlargest(2, ranked.values())
        if first - second >= CLEAR_LEAD:
            cutoff = MIN_WITH_LEAD
    scores = {key: score for key, score in ranked.items() if score >= cutoff}
    return Evidence(prompt, "hybrid", scores)


async def _compare(base, prompt, labels, check, preview):
    model = settings.embedding_model
    async with ollama_http.client(timeout=httpx.Timeout(4, connect=.7)) as client:
        await check()
        digest = await _installed(client, base, model)
        results = [None] * (len(labels) + 1)
        missing = [(0, None, prompt)]
        for index, (_, _, title, usage) in enumerate(labels, 1):
            text = (title + "\n" + usage).strip()
            key = (base, model, digest, hashlib.sha256(text.encode()).digest())
            with _lock:
                vector = _vectors.get(key)
                if vector is not None:
                    _vectors.move_to_end(key)
            if vector is None:
                missing.append((index, key, text))
            else:
                results[index] = vector
        for offset in range(0, len(missing), BATCH):
            batch = missing[offset:offset + BATCH]
            keys = [labels[i - 1][:2] for i, _, _ in batch if i]
            if not await asyncio.to_thread(reference_desk.may_embed, keys, preview=preview):
                return Evidence(matching="skipped")
            await check()
            values = await _batch(client, base, model, [text for _, _, text in batch])
            await check()
            for (index, key, _), vector in zip(batch, values):
                if index and len(vector) != len(results[0]):
                    raise ValueError("Inconsistent embedding dimensions")
                results[index] = vector
                if key is not None:
                    with _lock:
                        _vectors[key] = vector
                        if len(_vectors) > CACHE_SIZE:
                            _vectors.popitem(last=False)
    return await asyncio.to_thread(_select, prompt, labels, results)


async def prepare(prompt, *, preview=False, disconnected=None, cancel_event=None):
    """Use Chat's existing queue admission. Preview never jumps queued work."""
    labels = await asyncio.to_thread(reference_desk.semantic_labels, prompt, preview=preview)
    if not labels:
        return Evidence()
    fallback = Evidence(matching="keywords")
    job = None

    async def check():
        if ((cancel_event is not None and cancel_event.is_set())
                or (disconnected and await disconnected())):
            raise QueueCancelled()

    try:
        base = _local_url()
        if not base:
            return fallback
        if preview:
            job = queue.enqueue("embedding", "Reference Desk preview")
            cancel_event = job.cancel_event
            if not queue.try_start(job):
                cancel_event.set()
                return fallback
        return await asyncio.wait_for(_compare(base, prompt, labels, check, preview),
                                      PREVIEW_TIMEOUT if preview else CHAT_TIMEOUT)
    except (httpx.HTTPError, httpx.InvalidURL, asyncio.TimeoutError, ValueError, TypeError,
            KeyError, AttributeError, OverflowError, OSError):
        # Never expose provider errors or turn a failed comparison into a hit.
        return fallback
    except (asyncio.CancelledError, QueueCancelled):
        if job:
            job.cancel_event.set()
        raise
    finally:
        if job:
            queue.finish(job)
