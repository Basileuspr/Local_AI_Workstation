"""FIFO admission for local inference, with cancellable waits and GPU handoff.

Request bodies remain with their submitting handlers; this queue never writes
prompts to disk. History is limited to the current backend run.
"""
from __future__ import annotations

from services import ollama_http

import asyncio
import inspect
import threading
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timezone

from services.gpu_coordination import gpu_coordinator
from services.image_admission import GpuBusy

TERMINAL = {"completed", "failed", "cancelled"}


def now():
    return datetime.now(timezone.utc).isoformat()


class QueueCancelled(Exception):
    pass


@dataclass
class Job:
    kind: str
    label: str
    request_id: str
    owner: str
    project_id: str | None = None
    session_id: str | None = None
    id: str = field(default_factory=lambda: uuid.uuid4().hex)
    status: str = "queued"
    created_at: str = field(default_factory=now)
    started_at: str | None = None
    finished_at: str | None = None
    error: str | None = None
    cancel_event: threading.Event = field(default_factory=threading.Event)
    cancel_callback: object = None
    stage: str | None = None
    requires_gpu: bool = True
    timing_profile: str | None = None
    cpu_lane: str | None = None
    model: str | None = None
    stage_detail: str | None = None
    image_reservation: object = field(default=None, repr=False)

    def release_image_reservation(self):
        if self.image_reservation is not None:
            self.image_reservation.close()
            self.image_reservation = None


class RequestQueue:
    def __init__(self, coordinator=None):
        self.coordinator = coordinator or gpu_coordinator
        self._lock = threading.RLock()
        self.jobs: list[Job] = []
        self.active: Job | None = None
        self.paused = False

    def enqueue(self, kind, label, request_id=None, *, owner=None, project_id=None, session_id=None, cancel=None,
                requires_gpu=True, timing_profile=None, cpu_lane=None, model=None):
        request_id = request_id or uuid.uuid4().hex
        with self._lock:
            if any(job.kind == kind and job.request_id == request_id and job.status not in TERMINAL for job in self.jobs):
                raise ValueError("This request is already in the queue")
            job = Job(kind, str(label)[:160], request_id, owner or f"{kind}:{request_id}", project_id, session_id)
            job.cancel_callback = cancel
            job.requires_gpu = requires_gpu
            job.timing_profile = timing_profile
            job.cpu_lane = cpu_lane if not requires_gpu else None
            job.model = model
            finished = [entry for entry in self.jobs if entry.status in TERMINAL]
            remove = {entry.id for entry in finished[:-99]}
            self.jobs = [entry for entry in self.jobs if entry.id not in remove]
            self.jobs.append(job)
            return job

    def find(self, *, job_id=None, kind=None, request_id=None, project_id=None, include_finished=False):
        with self._lock:
            return next((job for job in reversed(self.jobs) if
                         (job_id is None or job.id == job_id) and
                         (kind is None or job.kind == kind) and
                         (request_id is None or job.request_id == request_id) and
                         (project_id is None or job.project_id == project_id) and
                         (include_finished or job_id is not None or job.status not in TERMINAL)), None)

    def try_start(self, job):
        with self._lock:
            if job.cancel_event.is_set():
                raise QueueCancelled("Request cancelled")
            if job.status == "running":
                return True
            if self.paused or job.status != "queued":
                return False
            if job.cpu_lane:
                lane = [entry for entry in self.jobs if entry.cpu_lane == job.cpu_lane and entry.status not in TERMINAL]
                if any(entry.status in {"running", "cancelling"} for entry in lane) or lane[0] is not job:
                    return False
            if job.requires_gpu:
                waiting = next((entry for entry in self.jobs if entry.status == "queued" and entry.requires_gpu), None)
                if self.active is not None or waiting is not job:
                    return False
                # Bound decoded images/PNG buffers while CPU output work overlaps
                # inference. Keep at most two output workers plus one GPU image.
                if job.kind == "image" and sum(entry.kind == "image" and entry.stage == "saving"
                                               and entry.status not in TERMINAL for entry in self.jobs) >= 2:
                    return False
                if not self.coordinator.reserve(job.owner):
                    return False
                self.active = job
            # CPU providers remain visible and cancellable without reserving
            # VRAM or delaying the GPU FIFO. Pause still holds new CPU work.
            job.status = "running"
            job.started_at = now()
            return True

    async def wait(self, job, client_request=None):
        while True:
            if client_request is not None and await client_request.is_disconnected():
                await self.cancel(job)
                raise QueueCancelled("Submitting window disconnected")
            if self.try_start(job):
                return
            await asyncio.sleep(0.15)

    async def handoff(self, job, owner):
        """Change providers after the previous provider exits, retaining FIFO admission."""
        while True:
            with self._lock:
                if job.cancel_event.is_set():
                    raise QueueCancelled("Request cancelled between stages")
                if self.active is not job:
                    raise ValueError("Only the running request can change providers")
                self.coordinator.release(job.owner)
                if self.coordinator.reserve(owner):
                    job.owner = owner
                    return
            # An external GPU task may have claimed the lease after analysis.
            await asyncio.sleep(0.15)

    def suspend_for_tools(self, job):
        """Provider round has exited; let nested tools enter the normal FIFO."""
        with self._lock:
            if self.active is not job:
                raise ValueError("Only the active chat can suspend for tools")
            self.coordinator.release(job.owner)
            self.active = None
            job.requires_gpu = False
            job.stage = 'tools'

    def resume_after_tools(self, job):
        with self._lock:
            if job.cancel_event.is_set(): raise QueueCancelled()
            job.requires_gpu = True
            job.status = 'queued'
            job.stage = 'preparing_model'
            self.jobs.remove(job)
            self.jobs.append(job)

    async def cancel(self, job):
        with self._lock:
            if job.status in TERMINAL or job.cancel_event.is_set():
                return False
            job.cancel_event.set()
            running = job.status == "running"
            job.status = "cancelling" if running else "cancelled"
            if not running:
                job.finished_at = now()
            callback = job.cancel_callback if running else None
        if callback:
            result = callback()
            if inspect.isawaitable(result):
                await result
        return True

    def release_gpu_for_output(self, job):
        """The provider has exited GPU work; CPU saving is still cancellable."""
        with self._lock:
            if self.active is not job:
                raise ValueError("Only the active GPU request can begin saving")
            job.release_image_reservation()
            self.coordinator.release(job.owner)
            self.active = None
            job.requires_gpu = False
            job.stage = "saving"

    def set_stage(self, job, stage, detail=None):
        with self._lock:
            if job.status not in TERMINAL:
                job.stage = stage
                job.stage_detail = detail

    def finish(self, job, error=None):
        with self._lock:
            job.release_image_reservation()
            job.status = "cancelled" if job.cancel_event.is_set() else "failed" if error else "completed"
            job.error = str(error) if error else None
            job.finished_at = now()
            job.cancel_callback = None
            if self.active is job:
                # Never release on cancellation alone: the provider must exit.
                self.coordinator.release(job.owner)
                self.active = None

    def snapshot(self):
        with self._lock:
            positions = {}
            entries = []
            for job in self.jobs:
                if job.status == "queued":
                    lane = "gpu" if job.requires_gpu else job.cpu_lane or job.id
                    positions[lane] = positions.get(lane, 0) + 1
                entries.append({key: getattr(job, key) for key in (
                    "id", "kind", "label", "request_id", "project_id", "session_id",
                    "status", "created_at", "started_at", "finished_at", "error", "stage", "stage_detail", "model", "requires_gpu", "timing_profile", "cpu_lane")})
                entries[-1]["position"] = positions[lane] if job.status == "queued" else None
            return {"jobs": entries, "paused": self.paused, "gpu_owner": self.coordinator.current_owner(), "reported_at": now()}


queue = RequestQueue()


async def _verify_ollama_release(client, url, attempts=12):
    """An unload acknowledgement can precede eviction or a new client loading a model."""
    quiet = 0
    for _ in range(attempts):
        await asyncio.sleep(0.25)
        response = await client.get(f"{url}/api/ps")
        response.raise_for_status()
        models = response.json()["models"]
        if not isinstance(models, list):
            raise GpuBusy("Could not verify Ollama GPU usage.")
        if any(model.get("size_vram") != 0 for model in models):
            quiet = 0
        else:
            quiet += 1
            if quiet == 2:
                return
    raise GpuBusy("Ollama is still using the GPU. Stop other local model jobs before generating.")


async def prepare_runtime(kind):
    """Free idle allocations from the other provider before starting a job."""
    from config import settings
    from starlette.concurrency import run_in_threadpool
    from services.image_generation import manager as image_manager
    if kind in {"chat", "compact", "analysis", "embedding"}:
        await run_in_threadpool(image_manager.park_for_chat)
    else:
        import httpx
        contacted = False
        try:
            async with ollama_http.client(timeout=20) as client:
                response = await client.get(f"{settings.ollama_base_url}/api/ps")
                contacted = True
                response.raise_for_status()
                for model in response.json().get("models", []):
                    name = model.get("name") or model.get("model")
                    if name:
                        result = await client.post(f"{settings.ollama_base_url}/api/generate", json={"model": name, "keep_alive": 0})
                        result.raise_for_status()
                if kind == "image":
                    await _verify_ollama_release(client, settings.ollama_base_url)
        except httpx.ConnectError:
            # Image inference and training do not require a running Ollama.
            if contacted and kind == "image":
                raise GpuBusy("Lost contact with Ollama while verifying GPU release.")
        except httpx.TimeoutException as exc:
            if kind == "image":
                raise GpuBusy("Ollama did not respond in time. Check other local GPU jobs.") from exc
            raise
