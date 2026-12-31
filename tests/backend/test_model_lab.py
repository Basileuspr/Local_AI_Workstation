from pathlib import Path
import json
import threading
import time

import pytest
from fastapi import HTTPException
from pydantic import ValidationError
from routes import model_lab as lab


def checkpoint(folder):
    folder.mkdir()
    for name in ("config.json", "tokenizer.json", "model.safetensors"):
        (folder / name).write_text("{}")
    return folder


@pytest.fixture
def source(tmp_path, monkeypatch):
    monkeypatch.setattr(lab, "ROOT", tmp_path / "lab")
    monkeypatch.setattr(lab, "interpreter", lambda engine: Path(__file__))
    return checkpoint(tmp_path / "source")


def wait():
    for _ in range(250):
        status = lab.status()
        if not status["active"]:
            return status["runs"][0]
        time.sleep(.02)
    pytest.fail("Model job did not terminate")


def test_stage_blocks_custom_code_and_external_weights(source, tmp_path):
    (source / "unsafe.py").write_text("raise Exception()")
    lab.worker.stage(str(source), tmp_path / "copy")
    assert not (tmp_path / "copy" / "unsafe.py").exists()
    (source / "config.json").write_text('{"auto_map":{"AutoModel":"unsafe.Test"}}')
    with pytest.raises(ValueError):
        lab.worker.validate(source)
    (source / "config.json").write_text("{}")
    (source / "model.safetensors.index.json").write_text(json.dumps({"weight_map": {"x": "../outside.safetensors"}}))
    with pytest.raises(ValueError):
        lab.worker.validate(source)


def test_presets_and_paths(source):
    fields = dict(engine="heretic", preset="10", source=str(source))
    with pytest.raises(ValidationError):
        lab.Edit(**fields, name="../overwrite")
    for change in [dict(preset="basic"), dict(source="https://example.org/x"), dict(source="../other")]:
        with pytest.raises(HTTPException):
            lab.start(lab.Edit(**(fields | change), name="test"))
    assert "--trial-index" in lab.worker.arguments("heretic", source, "out", "10")
    assert "--method" in lab.worker.arguments("obliteratus", source, "out", "basic")


def test_save_register_retry_and_history(source, monkeypatch):
    def execute(args, folder, cancel, env):
        assert env["CUDA_VISIBLE_DEVICES"] == "-1" and "HF_TOKEN" not in env
        checkpoint(folder / "result")

    def reject(*args):
        raise RuntimeError("Unsupported tokenizer")

    monkeypatch.setattr(lab, "execute", execute)
    monkeypatch.setattr(lab, "register", reject)
    data = lab.Edit(engine="heretic", preset="10", source=str(source), name="test", register=False)
    key = lab.start(data)["id"]
    assert wait()["state"] == "Saved"
    lab.retry(key)
    failed = wait()
    assert failed["ready"] and not failed["registered"] and "tokenizer" in failed["error"]
    monkeypatch.setattr(lab, "register", lambda *args: None)
    lab.retry(key)
    assert wait()["registered"]
    with pytest.raises(HTTPException):
        lab.retry(key)
    lab.start(data)
    assert wait()["tag"] != failed["tag"]
    assert len(lab.status()["runs"]) == 2


def test_no_parallel_edits_or_partial_registration(source, monkeypatch):
    started = threading.Event()

    def block(args, folder, cancel, env):
        started.set()
        cancel.wait(5)
        raise InterruptedError()

    monkeypatch.setattr(lab, "execute", block)
    edit = lab.Edit(engine="obliteratus", preset="basic", source=str(source), name="test")
    key = lab.start(edit)["id"]
    assert started.wait(2)
    with pytest.raises(HTTPException):
        lab.start(edit)
    lab.stop(key)
    result = wait()
    assert result["state"] == "Stopped" and not result["ready"]
