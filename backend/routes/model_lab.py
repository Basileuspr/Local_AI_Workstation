"""Local checkpoint editing and opt-in registration with the desktop Ollama service."""
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import threading
from typing import Literal
from uuid import uuid4

import psutil
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from config import PROJECT_ROOT, settings
from services import model_lab_worker as worker

router = APIRouter(prefix="/model-lab")
PRESETS = {"heretic": ("10", "30", "100"), "obliteratus": ("basic", "advanced", "surgical")}
ROOT = settings.models_dir / "model-lab"
LOCK = threading.RLock()
active = None


class Edit(BaseModel):
    engine: Literal["heretic", "obliteratus"]
    preset: str
    source: str = Field(min_length=1, max_length=512)
    name: str = Field(pattern=r"^[a-z0-9][a-z0-9_-]{0,47}$")
    device: Literal["cpu", "auto"] = "cpu"
    auto_register: bool = Field(default=True, alias="register")


def interpreter(engine):
    return PROJECT_ROOT / "venv" / f"lab-{engine}" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def environment():
    allowed = "PATH SYSTEMROOT WINDIR TEMP TMP USERPROFILE LOCALAPPDATA APPDATA HOMEDRIVE HOMEPATH CUDA_PATH"
    env = {k: os.environ[k] for k in allowed.split() if k in os.environ}
    env.update(USERNAME="model-lab", HF_HOME=str(ROOT / "cache"), HF_HUB_DISABLE_IMPLICIT_TOKEN="1",
               HF_HUB_DISABLE_TELEMETRY="1", DO_NOT_TRACK="1", TOKENIZERS_PARALLELISM="false")
    return env


def save(folder, record):
    temp = folder / "status.tmp"
    temp.write_text(json.dumps(record), encoding="utf8")
    temp.replace(folder / "status.json")


def read(folder):
    record = json.loads((folder / "status.json").read_text(encoding="utf8"))
    if record["id"] != folder.name or not re.fullmatch(r"[a-z0-9_-]{1,48}-[a-f0-9]{12}:latest", record["tag"]):
        raise ValueError("Invalid run record")
    return record


def execute(args, folder, cancel, env):
    with (folder / "run.log").open("ab") as log:
        with subprocess.Popen(args, cwd=folder, env=env, stdin=subprocess.DEVNULL,
                              stdout=log, stderr=log, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as proc:
            while proc.poll() is None:
                if cancel.wait(.3):
                    # Windows venv launchers spawn the actual interpreter as a child.
                    try:
                        children = psutil.Process(proc.pid).children(recursive=True)
                    except psutil.NoSuchProcess:
                        children = []
                    for child in reversed(children):
                        try:
                            child.kill()
                        except psutil.NoSuchProcess:
                            pass
                    if proc.poll() is None:
                        proc.kill()
                    raise InterruptedError("Stopped")
            if proc.returncode:
                raise RuntimeError(f"Process exited with code {proc.returncode}. See run log.")


def register(folder, tag, cancel):
    url = settings.ollama_base_url
    if not re.fullmatch(r"http://(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?", url):
        raise ValueError("Registration requires a local Ollama endpoint.")
    ollama = shutil.which("ollama")
    if not ollama:
        raise ValueError("Install Ollama and restart Workstation to register results.")
    worker.validate(folder / "result")
    converter = (PROJECT_ROOT / "venv" / "lab-conversion" /
                 "llama.cpp-7b923e60af99239b876f33c192b736623ab573cf" / "convert_hf_to_gguf.py")
    if not converter.is_file() or not interpreter("gguf").is_file():
        raise ValueError("Install the Model Lab GGUF converter before registration.")
    # This Windows Ollama build routes direct SafeTensors imports through MLX.
    gguf = folder / "export.gguf"
    try:
        execute([str(interpreter("gguf")), "-X", "utf8", str(converter), "result",
                 "--outfile", gguf.name, "--outtype", "f16"], folder, cancel,
                dict(environment(), HF_HUB_OFFLINE="1", CUDA_VISIBLE_DEVICES="-1", PYTHONNOUSERSITE="1"))
        (folder / "Modelfile").write_text("FROM ./export.gguf\n", encoding="utf8")
        if cancel.is_set():
            raise InterruptedError("Stopped")
        execute([ollama, "create", tag, "-f", "Modelfile"], folder, cancel, dict(environment(), OLLAMA_HOST=url))
    finally:
        gguf.unlink(missing_ok=True)


def run(folder, record, cancel, edit):
    global active
    try:
        if edit:
            env = environment()
            if edit.device == "cpu":
                env.update(CUDA_VISIBLE_DEVICES="-1", OMP_NUM_THREADS="2", MKL_NUM_THREADS="2")
            execute([str(interpreter(edit.engine)), "-I", "-X", "utf8", "-u", worker.__file__,
                     edit.engine, edit.source, edit.preset], folder, cancel, env)
            worker.validate(folder / "result")
            record.update(ready=True, state="Saved")
        if not edit or edit.auto_register:
            if cancel.is_set():
                raise InterruptedError("Stopped")
            record.update(state="Adding to Ollama")
            with LOCK:
                save(folder, record)
            register(folder, record["tag"], cancel)
            record.update(state="Registered", registered=True)
    except Exception as exc:
        record.update(state="Stopped" if cancel.is_set() else "Failed", error=str(exc))
    finally:
        for staged in folder.glob("input-*"):
            if staged.is_dir() and not staged.is_symlink():
                shutil.rmtree(staged, ignore_errors=True)
        with LOCK:
            try:
                save(folder, record)
            finally:
                active = None


def launch(folder, record, edit=None):
    global active
    cancel = threading.Event()
    record.update(state="Processing" if edit else "Adding to Ollama", error="")
    save(folder, record)
    active = (folder.name, cancel)
    thread = threading.Thread(target=run, args=(folder, record, cancel, edit), daemon=True)
    try:
        thread.start()
    except RuntimeError:
        active = None
        raise
    return {"id": folder.name}


@router.post("/runs")
def start(edit: Edit):
    with LOCK:
        if active:
            raise HTTPException(409, "A model job is already running.")
        if edit.preset not in PRESETS[edit.engine] or not interpreter(edit.engine).is_file():
            raise HTTPException(400, "Engine or preset unavailable.")
        if not re.fullmatch(r"[\w-]+/[\w][\w.-]*", edit.source):
            path = Path(edit.source)
            if edit.source.startswith(("\\\\", "//")) or not path.is_absolute() or not path.is_dir():
                raise HTTPException(400, "Choose a local checkpoint directory or enter publisher/model.")
            try:
                worker.validate(path)
            except (ValueError, OSError, KeyError, TypeError, AttributeError) as exc:
                raise HTTPException(400, f"Invalid checkpoint. {exc}") from exc
        key = uuid4().hex
        folder = ROOT / "runs" / key
        folder.mkdir(parents=True)
        return launch(folder, dict(id=key, engine=edit.engine, device=edit.device, preset=edit.preset, source=edit.source,
                                  tag=f"{edit.name}-{key[:12]}:latest", ready=False, registered=False), edit)


@router.post("/runs/{key}/register")
def retry(key: str):
    with LOCK:
        if active:
            raise HTTPException(409, "A model job is already running.")
        folder = ROOT / "runs" / key
        if not re.fullmatch("[a-f0-9]{32}", key) or not (folder / "status.json").is_file():
            raise HTTPException(404, "Unknown run.")
        record = read(folder)
        if not record["ready"] or record["registered"]:
            raise HTTPException(409, "Choose a saved, unregistered checkpoint.")
        return launch(folder, record)


@router.post("/runs/{key}/stop")
def stop(key: str):
    with LOCK:
        if not active or active[0] != key:
            raise HTTPException(409, "This job is no longer active.")
        active[1].set()
        return {"id": key}


@router.get("")
def status():
    records = []
    with LOCK:
        current = active[0] if active else None
        for path in (ROOT / "runs").glob("*/status.json"):
            try:
                folder = path.parent
                item = read(folder)
                if folder.name != current and item["state"] in ("Processing", "Adding to Ollama"):
                    item["state"] = "Interrupted"
                item.update(updated=path.stat().st_mtime, folder=str(folder / "result"))
                log = folder / "run.log"
                if log.is_file() and (item["state"] == "Failed" or folder.name == current):
                    with log.open("rb") as stream:
                        stream.seek(max(0, log.stat().st_size - 2400))
                        item["log"] = re.sub(r"\x1b\[[0-9;?]*[a-zA-Z]", "", stream.read().decode("utf8", "replace"))
                records.append(item)
            except (OSError, KeyError, ValueError, TypeError):
                continue
    return {"active": current, "runs": sorted(records, key=lambda r: -r["updated"]),
            "engines": {name: options for name, options in PRESETS.items() if interpreter(name).is_file()}}
