"""Scene persistence/lineage use temporary storage and fake image inference."""
import asyncio
import hashlib
import io
import uuid
from pathlib import Path

import pytest
from PIL import Image
from services.image_workflows import store, scenes, runner
from services.image_workflows.contracts import UpdateRequest, ScenePatchRequest, SceneFrameRequest, SceneIdentityRequest
from services.image_workflows.scene_state import SceneState, patch_state, build_prompt
from services.image_workflows.providers import StageResult
from services.gpu_coordination import GpuCoordinator
from services.request_queue import RequestQueue


def initial_state():
    return SceneState.model_validate({
        "character": {"name": "Mira", "appearance": "short brown hair", "clothing": "blue work shirt"},
        "environment": {"location": "woodworking bench", "background": "plain brick wall"},
        "camera": {"framing": "waist-up", "angle": "eye level", "focal_length": "50 mm"},
        "lighting": {"source": "window", "direction": "left", "intensity": "soft"},
        "body": {"right_hand": "gripping screwdriver", "left_hand": "holding board"},
        "objects": [{"id": "driver", "name": "screwdriver", "position": "tip seated in screw", "contact": "right hand"},
                    {"id": "screw", "name": "screw", "progression": "50% inserted into board"}],
        "current_action": "right wrist aligned with screwdriver"})


def test_patch_preserves_every_unchanged_detail_and_describes_visible_result():
    before = initial_state()
    changed = patch_state(before, {"body": {"wrist_rotation": "further clockwise"},
        "objects": [{"id": "screw", "progression": "70% inserted into board"}],
        "current_action": "right hand grips screwdriver with wrist rotated clockwise"})
    assert changed.character == before.character and changed.environment == before.environment
    assert changed.camera == before.camera and changed.lighting == before.lighting
    assert changed.body.right_hand == before.body.right_hand
    assert changed.objects[0] == before.objects[0]
    assert before.objects[1].progression.startswith("50%")
    prompt = build_prompt(changed)
    for detail in ("blue work shirt", "tip seated in screw", "70% inserted", "further clockwise", "50 mm"):
        assert detail in prompt
    assert "50% inserted" not in prompt
    assert len(patch_state(changed, {}, ["driver"]).objects) == 1


@pytest.mark.parametrize("changes", [{"surprise": "value"}, {"body": {"unknown": "x"}},
    {"objects": [{"id":"x"}, {"id":"x"}]}, {"objects": [{"name": "no ID"}]}, {"character": None}])
def test_invalid_patches_do_not_change_original(changes):
    original = initial_state()
    with pytest.raises(ValueError): patch_state(original, changes)
    assert original == initial_state()


@pytest.fixture
def runtime(tmp_path, monkeypatch):
    from services import image_generation
    monkeypatch.setattr(store, "ROOT", tmp_path / "workflows")
    gpu = GpuCoordinator()
    monkeypatch.setattr(runner, "queue", RequestQueue(gpu))
    monkeypatch.setattr(runner, "gpu_coordinator", gpu)
    monkeypatch.setattr(runner, "provider_catalog", lambda: {"providers": [
        {"id":key, "available":True, "operations":operations, "models":[{"id":"local"}]}
        for key, operations in (("local-sdxl", ["txt2img", "img2img"]), ("local-sdxl-ip-adapter", ["multi_reference"]))]})
    monkeypatch.setattr(image_generation, "prompt_token_status", lambda *args: {"prompt":{"chunks_required":1}, "negative_prompt":{"chunks_required":1}})
    async def prepare(kind): pass
    monkeypatch.setattr(runner, "prepare_runtime", prepare)
    requests = []
    class Provider:
        operations = {"txt2img", "img2img", "multi_reference"}
        async def execute(self, request, context):
            requests.append(request)
            image = Image.new("RGB", (request.stage.width, request.stage.height), "blue" if request.source is None else "red")
            if request.body:
                from services.image_workflows.body_motion import prepare
                subject = prepare(request.body, request.source)
                image = subject.finish(subject.source)
            path = context.output_dir / f"{uuid.uuid4().hex}.png"
            image.save(path)
            return StageResult((path,), metadata={"seed":request.prompt_settings.seed,
                "reference_sha256": [ref.stem for ref in request.references],
                "conditioning_applied": bool(request.references)})
    monkeypatch.setattr(runner, "provider_factory", lambda: {"local-sdxl":Provider(), "local-sdxl-ip-adapter":Provider()})
    workflow = store.create("Screwdriver scene", "scene")
    workflow.scene.state = initial_state()
    workflow.scene.model_id = "local"
    workflow.scene.width = workflow.scene.height = 256
    workflow.prompt_settings.seed = 42
    workflow = scenes.save(workflow)
    return workflow, runner.Runner(), requests


async def generate(workflow, manager):
    run = await manager.start(workflow.id, workflow.revision)
    await asyncio.wait_for(manager.active[(workflow.id, run["id"])].task, 4)
    record = runner.read_run(workflow.id, run["id"])
    assert record["status"] == "completed", record["error"]
    return {"workflow_id": workflow.id, "job_id": run["id"], "output_id": record["outputs"][0]["id"]}


@pytest.mark.parametrize("steps,guidance", [(30, 7), (200, 30)])
def test_first_frame_continuation_restore_and_branch_preserve_snapshots(runtime, steps, guidance):
    workflow, manager, requests = runtime
    workflow.prompt_settings.steps = steps
    workflow.prompt_settings.guidance = guidance
    workflow = scenes.save(workflow)
    async def scenario():
        first = await generate(workflow, manager)
        snapshot_path = runner._job_dir(workflow.id, first["job_id"]) / "job.json"
        immutable = snapshot_path.read_bytes()
        current = scenes.choose_frame(workflow.id, SceneFrameRequest(revision=workflow.revision, frame=first, action="continue"))
        assert current.scene.parent_frame.model_dump() == first
        assert current.prompt_settings.seed == 43
        current = scenes.patch(current.id, ScenePatchRequest(revision=current.revision, changes={"objects":[{"id":"screw", "progression":"70% inserted"}]}))
        assert current.scene.state.body.right_hand == "gripping screwdriver"
        second = await generate(current, manager)
        assert requests[0].source is None and requests[0].stage.operation == "txt2img"
        assert requests[1].source.is_file() and requests[1].stage.operation == "img2img"
        assert "70% inserted" in requests[1].prompt_settings.prompt
        assert requests[1].stage.strength == .25
        assert all(request.prompt_settings.steps == steps and request.prompt_settings.guidance == guidance for request in requests)
        assert snapshot_path.read_bytes() == immutable
        frames = scenes.frames(workflow.id)["frames"]
        assert len(frames) == 2 and frames[0]["scene"]["parent_frame"] == first
        restored = scenes.choose_frame(current.id, SceneFrameRequest(revision=current.revision, frame=first, action="restore"))
        assert restored.scene.source_asset_id is None and restored.prompt_settings.seed == 42
        assert restored.prompt_settings.steps == steps and restored.prompt_settings.guidance == guidance
        assert restored.scene.state.objects[1].progression.startswith("50%")
        branch = scenes.choose_frame(restored.id, SceneFrameRequest(revision=restored.revision, frame=second, action="branch"))
        assert branch.id != restored.id and branch.parent.workflow_id == restored.id
        assert branch.scene.parent_frame.model_dump() == second
        assert branch.scene.state.objects[1].progression == "70% inserted"
        owned, _ = store.asset_path(branch.id, branch.scene.source_asset_id)
        assert owned.is_relative_to(store._directory(branch.id))
        assert store.get(branch.id) == branch
        assert len(scenes.frames(workflow.id)["frames"]) == 2
    asyncio.run(scenario())


def test_revision_conflict_and_missing_source_block_without_resetting(runtime):
    workflow, manager, _ = runtime
    old = workflow.model_dump()
    with pytest.raises(store.Conflict):
        scenes.patch(workflow.id, ScenePatchRequest(revision=workflow.revision - 1, changes={"current_action":"other"}))
    assert store.get(workflow.id).model_dump() == old
    workflow.scene.source_asset_id = "a" * 64
    workflow = scenes.save(workflow)
    assert not runner.preflight(workflow)["ready"]
    with pytest.raises(ValueError): asyncio.run(manager.start(workflow.id, workflow.revision))
    assert scenes.frames(workflow.id)["frames"] == []


def test_identity_references_are_owned_copies_and_do_not_rewrite_descriptions(runtime, tmp_path, monkeypatch):
    from services.faces import bank, store as face_store
    workflow, _, _ = runtime
    crop = tmp_path / "crop.png"
    Image.new("RGB", (32, 32), "green").save(crop)
    entry = {"dataset_id":"a" * 32, "face_id":"b" * 32}
    monkeypatch.setattr(bank, "reference_bundle", lambda _: {"character_id":"c" * 32, "name":"Mira profile", "primary_reference":entry, "additional_references":[]})
    monkeypatch.setattr(face_store, "crop_path", lambda *_: crop)
    saved = scenes.attach_identity(workflow.id, SceneIdentityRequest(revision=workflow.revision, character_id="c" * 32))
    assert saved.scene.state.character.clothing == "blue work shirt"
    assert saved.scene.state.character.profile_id == "c" * 32
    copied, _ = store.asset_path(saved.id, saved.scene.identity_asset_ids[0])
    assert copied.read_bytes() == crop.read_bytes() and copied != crop
    assert saved.stages[0].reference_asset_ids == saved.scene.identity_asset_ids
    assert saved.stages[0].provider_slot == 'local-sdxl-ip-adapter'
    assert saved.stages[0].operation == 'multi_reference'
    assert saved.stages[0].source.id == saved.scene.identity_asset_ids[0]


def test_scene_routes_validate_state_and_keep_generated_prompt_authoritative(runtime):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from routes.image_workflows import router
    app = FastAPI()
    app.include_router(router)
    workflow, _, _ = runtime
    client = TestClient(app)
    prefix = f"/image-workflows/{workflow.id}"
    response = client.patch(prefix + "/scene", json={"revision":workflow.revision, "changes":{"body":{"wrist_rotation":"clockwise"}}})
    assert response.status_code == 200, response.text
    saved = response.json()
    assert "clockwise" in saved["prompt_settings"]["prompt"]
    invalid = client.patch(prefix + "/scene", json={"revision":saved["revision"], "changes":{"lighting":{"intensity":{}}}})
    assert invalid.status_code == 422
    assert client.get(prefix).json() == saved


def with_references(workflow):
    for color in ("green", "yellow"):
        data = io.BytesIO()
        Image.new("RGB", (48, 48), color).save(data, "PNG")
        workflow = store.add_asset(workflow.id, workflow.revision, f"{color}.png", data.getvalue())
    workflow.scene.identity_asset_ids = [asset.id for asset in workflow.assets]
    workflow.scene.identity_conditioning = "ip_adapter"
    workflow.scene.reference_scale = .7
    return scenes.save(workflow)


@pytest.mark.parametrize("seed_mode,expected_seeds", [("advance", [42,43,44]), ("fixed", [42,42,42])])
def test_original_references_survive_continuation_and_independent_branch(runtime, seed_mode, expected_seeds):
    workflow, manager, requests = runtime
    workflow = with_references(workflow)
    workflow.scene.continuation_seed = seed_mode
    workflow = scenes.save(workflow)
    reference_ids = workflow.scene.identity_asset_ids[:]
    original_bytes = [store.asset_path(workflow.id, key)[0].read_bytes() for key in reference_ids]
    async def scenario():
        first = await generate(workflow, manager)
        current = scenes.choose_frame(workflow.id, SceneFrameRequest(revision=workflow.revision, frame=first, action="continue"))
        current = scenes.patch(current.id, ScenePatchRequest(revision=current.revision, changes={"current_action":"chin slightly raised"}))
        second = await generate(current, manager)
        branch = scenes.choose_frame(current.id, SceneFrameRequest(revision=current.revision, frame=second, action="branch"))
        await generate(branch, manager)
        assert requests[0].source == store.asset_path(workflow.id, reference_ids[0])[0]
        assert requests[1].source != requests[0].source
        for request, seed in zip(requests, expected_seeds):
            assert request.stage.operation == "multi_reference"
            assert request.stage.reference_scale == .7
            assert request.prompt_settings.seed == seed
            assert [p.read_bytes() for p in request.references] == original_bytes
        assert branch.scene.identity_asset_ids == reference_ids
        assert all(p.is_relative_to(store._directory(branch.id)) for p in requests[2].references)
        assert [store.asset_path(workflow.id, key)[0].read_bytes() for key in reference_ids] == original_bytes
    asyncio.run(scenario())


def test_reference_mode_fails_closed_without_references_or_provider(runtime, monkeypatch):
    workflow, manager, requests = runtime
    workflow.scene.identity_conditioning = "ip_adapter"
    workflow = scenes.save(workflow)
    assert "references_required" in {issue["code"] for issue in runner.preflight(workflow)["issues"]}
    workflow = with_references(workflow)
    monkeypatch.setattr(runner, "provider_catalog", lambda: {"providers": []})
    with pytest.raises(ValueError):
        asyncio.run(manager.start(workflow.id, workflow.revision))
    assert requests == []


@pytest.mark.parametrize("chunks,ready", [(1, True), (4, True), (5, False)])
def test_reference_scene_long_prompt_limit(runtime, monkeypatch, chunks, ready):
    from services import image_generation
    workflow = with_references(runtime[0])
    monkeypatch.setattr(image_generation, "prompt_token_status", lambda *args: {"prompt":{"chunks_required":chunks}, "negative_prompt":{"chunks_required":1}})
    report = runner.preflight(workflow)
    assert report["ready"] is ready
    assert ("prompt_too_long" in {item["code"] for item in report["issues"]}) is (not ready)


def test_existing_scene_does_not_enable_reference_conditioning_implicitly(runtime):
    from services.image_workflows.contracts import Workflow
    workflow = with_references(runtime[0])
    legacy = workflow.model_dump()
    del legacy["scene"]["identity_conditioning"]
    del legacy["scene"]["reference_scale"]
    restored = Workflow.model_validate(legacy)
    assert restored.scene.identity_conditioning == "off"
    assert restored.stages[0].provider_slot == "local-sdxl"


def test_continuation_seed_policy_can_change_after_generation_and_wraps(runtime):
    workflow, manager, _ = runtime
    workflow.prompt_settings.seed = 4294967295
    workflow = scenes.save(workflow)
    async def scenario():
        frame = await generate(workflow, manager)
        current = scenes.choose_frame(workflow.id, SceneFrameRequest(revision=workflow.revision, frame=frame, action="continue"))
        assert current.prompt_settings.seed == 0
        current.scene.continuation_seed = "fixed"
        current = scenes.save(current)
        current = scenes.choose_frame(current.id, SceneFrameRequest(revision=current.revision, frame=frame, action="continue"))
        assert current.prompt_settings.seed == 4294967295
        assert current.scene.continuation_seed == "fixed"
        restored = scenes.choose_frame(current.id, SceneFrameRequest(revision=current.revision, frame=frame, action="restore"))
        assert restored.prompt_settings.seed == 4294967295
        assert restored.scene.continuation_seed == "advance"
    asyncio.run(scenario())


@pytest.fixture
def tracker(monkeypatch):
    from types import SimpleNamespace
    from services.faces.insight_onnx import provider
    from services.faces.providers import DetectedFace
    face = DetectedFace((10, 10, 110, 120), .95, ((35, 50), (85, 50)), (1., 0.))
    monkeypatch.setattr(provider, "status", lambda: SimpleNamespace(ready=True))
    monkeypatch.setattr(provider, "detect", lambda image, **kwargs: [face])
    return provider, face


def _upload(workflow, image):
    data = io.BytesIO()
    image.save(data, "PNG")
    return store.add_asset(workflow.id, workflow.revision, "guide.png", data.getvalue())


def _silhouette(x, coat="gold"):
    from PIL import ImageDraw
    image = Image.new("RGBA", (256, 256))
    draw = ImageDraw.Draw(image)
    for start, end, color in [(20, 59, "brown"), (60, 139, coat), (140, 199, "navy"), (200, 235, "black")]:
        draw.rectangle((x, start, x + 50, end), fill=color)
    return image


@pytest.fixture
def body_scene(runtime, tracker):
    from services.image_workflows.scene_state import BodyMotion
    workflow = with_references(runtime[0])
    for image in (Image.new("RGB", (256, 256), "skyblue"), _silhouette(20), _silhouette(160), _silhouette(130, "purple")):
        workflow = _upload(workflow, image)
    plate, start, turn, wrong = (a.id for a in workflow.assets[-4:])
    workflow.scene.identity_conditioning = "follow"
    workflow.scene.body_motion = BodyMotion(plate_asset_id=plate, guide_asset_id=start)
    return scenes.save(workflow), turn, wrong


def test_body_motion_links_approved_guides_and_stops_on_wrong_coat(runtime, body_scene, tracker, monkeypatch):
    from services.image_workflows.advanced_adapters import read_rgb
    from services.image_workflows.body_motion import prepare
    workflow, turn, wrong = body_scene
    _, manager, requests = runtime

    async def scenario():
        first = await generate(workflow, manager)
        check = runner.read_run(workflow.id, first["job_id"])["continuity"]
        active = store.get(workflow.id)
        assert check["similarity"] == 1 and check["appearance_similarity"] is None
        assert check["body_reference"]["frame_asset_id"] == active.scene.source_asset_id
        active.scene.body_motion.face_visible = False
        active.scene.body_motion.guide_asset_id = turn
        active = scenes.save(active)
        monkeypatch.setattr(tracker[0], "detect", lambda *args, **kwargs: [])
        second = await generate(active, manager)
        check = runner.read_run(active.id, second["job_id"])["continuity"]
        assert check["status"] == "matched" and check["similarity"] is None
        assert check["appearance_similarity"] > .95
        assert check["body_reference"]["last_guide_asset_id"] == turn
        assert requests[1].source.stem == active.scene.source_asset_id
        assert requests[1].references == requests[0].references
        subject = prepare(requests[1].body, requests[1].source)
        assert subject.previous.size == (51, 216)
        assert subject.previous.getpixel((20, 62)) == (255, 215, 0)
        result = read_rgb(runner.output_path(active.id, second["job_id"], second["output_id"])[0])
        assert result.getpixel((40, 100)) == (135, 206, 235)  # previous subject is gone
        assert result.getpixel((180, 100)) == (255, 215, 0)
        active = store.get(workflow.id)
        active.scene.body_motion.guide_asset_id = wrong
        active = scenes.save(active)
        third = await generate(active, manager)
        check = runner.read_run(active.id, third["job_id"])["continuity"]
        assert check["status"] == "held" and check["appearance_similarity"] is not None
        assert store.get(active.id).scene.parent_frame.model_dump() == second
        assert store.get(active.id).revision == active.revision

    asyncio.run(scenario())


def test_body_motion_rechecks_visible_return_and_never_reuses_foreign_approval(runtime, body_scene, tracker, monkeypatch):
    from services.faces.providers import DetectedFace
    workflow, turn, _ = body_scene
    _, manager, _ = runtime

    async def scenario():
        await generate(workflow, manager)
        active = store.get(workflow.id)
        active.scene.body_motion.face_visible = False
        active.scene.body_motion.guide_asset_id = turn
        active = scenes.save(active)
        face = DetectedFace((10, 10, 110, 120), .95, ((35, 50), (85, 50), (60, 70)), (0., 1.))
        monkeypatch.setattr(tracker[0], "detect", lambda image, **kw: [tracker[1] if image.width == 48 else face])
        frame = await generate(active, manager)
        check = runner.read_run(active.id, frame["job_id"])["continuity"]
        assert check["status"] == "held" and check["similarity"] == 0
        assert store.get(active.id).revision == active.revision
        for field in ("parent", "portrait", "source", "background"):
            draft = active.model_copy(deep=True)
            if field == "parent":
                draft.scene.parent_frame.workflow_id = "b" * 32
            elif field == "portrait":
                draft.scene.identity_asset_ids.reverse()
            elif field == "source":
                draft.scene.source_asset_id = draft.scene.identity_asset_ids[0]
            else:
                draft.scene.body_motion.plate_asset_id = draft.scene.source_asset_id
            assert any("face-visible" in issue["message"] for issue in runner.preflight(draft)["issues"])
        reset = scenes.choose_frame(active.id, SceneFrameRequest(revision=active.revision, frame=frame, action="follow"))
        assert reset.scene.body_motion is None

    asyncio.run(scenario())


@pytest.mark.parametrize("error", ["opaque", "clipped", "missing", "size", "unowned", "turned"])
def test_body_preflight_rejects_invalid_inputs(body_scene, error):
    workflow, _, _ = body_scene
    motion = workflow.scene.body_motion
    if error == "opaque":
        motion.guide_asset_id = motion.plate_asset_id
    elif error == "clipped":
        workflow = _upload(workflow, _silhouette(0))
        workflow.scene.body_motion.guide_asset_id = workflow.assets[-1].id
    elif error == "missing":
        motion.plate_asset_id = None
    elif error == "size":
        motion.plate_asset_id = workflow.scene.identity_asset_ids[0]
    elif error == "unowned":
        motion.guide_asset_id = "a" * 64
    else:
        motion.face_visible = False
    report = runner.preflight(workflow)
    assert not report["ready"] and not report["inputs_valid"]
    assert "body_motion" in {item["code"] for item in report["issues"]}


def test_body_mode_is_exclusive_and_requires_follow(body_scene):
    from services.image_workflows.scene_state import PortraitMotion
    workflow, _, _ = body_scene
    workflow.scene.portrait_motion = PortraitMotion()
    with pytest.raises(ValueError, match="Full-body guidance"):
        scenes.save(workflow)
    workflow.scene.portrait_motion = None
    workflow.scene.identity_conditioning = "off"
    with pytest.raises(ValueError, match="Full-body guidance"):
        scenes.save(workflow)


def test_follow_pins_first_face_and_rolls_source_without_user_selection(runtime, tracker):
    workflow, manager, requests = runtime
    workflow.scene.identity_conditioning = "follow"
    workflow = scenes.save(workflow)

    async def scenario():
        first = await generate(workflow, manager)
        current = store.get(workflow.id)
        anchor = current.scene.source_asset_id
        assert current.scene.identity_asset_ids == [anchor]
        assert current.scene.parent_frame.model_dump() == first
        assert requests[0].source is None and requests[0].follow_character
        assert runner.read_run(workflow.id, first["job_id"])["continuity"]["status"] == "anchored"
        current = scenes.patch(current.id, ScenePatchRequest(revision=current.revision, changes={"current_action":"leans left"}))
        second = await generate(current, manager)
        current = store.get(workflow.id)
        assert current.scene.source_asset_id != anchor
        assert current.scene.identity_asset_ids == [anchor]
        assert current.scene.parent_frame.model_dump() == second
        assert current.prompt_settings.seed == 44
        assert current.scene.state.current_action == "leans left"
        assert requests[1].references == (requests[1].source,)
        await generate(current, manager)
        assert requests[2].references == requests[1].references
        assert requests[2].source.stem == current.scene.source_asset_id
        check = scenes.frames(workflow.id)["frames"][0]["continuity"]
        assert check["status"] == "matched" and check["similarity"] == 1
        assert "embedding" not in str(check)
        assert store.get_job(workflow.id, first["job_id"])["snapshot"]["scene"]["identity_asset_ids"] == []
    asyncio.run(scenario())


@pytest.mark.parametrize("reason", ["none", "ambiguous", "different", "stale"])
def test_follow_keeps_old_source_on_uncertain_face_or_new_revision(runtime, tracker, reason, monkeypatch):
    from dataclasses import replace
    workflow, manager, _ = runtime
    provider, face = tracker

    async def scenario():
        first = await generate(workflow, manager)
        current = scenes.choose_frame(workflow.id, SceneFrameRequest(revision=workflow.revision, frame=first, action="follow"))
        assert current.scene.identity_conditioning == "follow"
        assert current.scene.identity_asset_ids == [current.scene.source_asset_id]
        def detect(image, **kwargs):
            if image.getpixel((0, 0)) == (0, 0, 255):
                return [face]
            if reason == "stale":
                scenes.patch(current.id, ScenePatchRequest(revision=current.revision, changes={"current_action":"newer edit"}))
                return [face]
            return {"none":[], "ambiguous":[face,face], "different":[replace(face, embedding=(0., 1.))]}[reason]
        monkeypatch.setattr(provider, "detect", detect)
        second = await generate(current, manager)
        after = store.get(current.id)
        assert after.scene.parent_frame.model_dump() == first
        assert after.scene.source_asset_id == current.scene.source_asset_id and after.assets == current.assets
        assert after.prompt_settings.seed == current.prompt_settings.seed
        if reason == "stale":
            assert after.scene.state.current_action == "newer edit"
        record = runner.read_run(current.id, second["job_id"])
        assert record["continuity"]["status"] == "held" and record["continuity"]["revision"] is None
        assert len(scenes.frames(workflow.id)["frames"]) == 2
    asyncio.run(scenario())


def test_follow_requires_models_and_nonzero_influence(runtime, tracker, monkeypatch):
    from types import SimpleNamespace
    from services.image_workflows.scene_state import PortraitMotion
    workflow, _, _ = runtime
    workflow.scene.identity_conditioning = "follow"
    workflow.scene.portrait_motion = PortraitMotion(x=50)
    workflow.scene.denoise = 0
    monkeypatch.setattr(tracker[0], "status", lambda: SimpleNamespace(ready=False))
    original = runner.provider_catalog()["providers"][0]
    monkeypatch.setattr(runner, "provider_catalog", lambda: {"providers":[original]})
    report = runner.preflight(scenes.save(workflow))
    assert {"portrait_required", "face_unavailable", "adapter_unavailable", "continuity_disabled"} <= {
        issue["code"] for issue in report["issues"]}


def test_portrait_motion_uses_absolute_screen_coordinates_and_rotation(tracker):
    np = pytest.importorskip("numpy")
    pytest.importorskip("cv2")
    from services.image_workflows.portrait_motion import pose_matrix
    from services.image_workflows.scene_state import PortraitMotion
    from dataclasses import replace
    _, face = tracker
    previous = replace(face, landmarks=((100, 90), (160, 90)))
    motion = PortraitMotion(x=18, y=24, tilt=12, scale=1.1)
    transform = pose_matrix(previous, face, motion, (256, 256))
    left, right = np.array([[*point, 1] for point in previous.landmarks]) @ transform.T
    assert np.allclose((left + right) / 2, [78, 74])
    assert np.linalg.norm(right - left) == pytest.approx(55)
    assert np.degrees(np.arctan2(*(right - left)[::-1])) == pytest.approx(12)
    with pytest.raises(ValueError, match="outside"):
        pose_matrix(previous, face, PortraitMotion(x=-100), (256, 256))
    with pytest.raises(ValueError):
        PortraitMotion(tilt=180)


def test_plate_removes_thin_strands_while_retaining_separate_scenery():
    np = pytest.importorskip("numpy")
    pytest.importorskip("cv2")
    from services.image_workflows.portrait_motion import background_plate
    rgb = np.full((256, 256, 3), [23, 38, 59], np.uint8)
    matte = np.zeros((256, 256), np.uint8)
    matte[40:, 85:172] = 255
    rgb[matte > 0] = [204, 70, 15]
    rgb[65, 62:85] = [235, 110, 55]  # Flyaway connected to the hair.
    rgb[47:97, 35] = [169, 162, 111]  # Isolated mast.
    rgb[190:210, 70] = [184, 122, 25]  # Fine detail below the eyes.
    plate = background_plate(rgb, matte, 120)
    assert np.array_equal(plate[65, 65], rgb[0, 0])
    assert np.array_equal(plate[:, 35], rgb[:, 35])
    assert np.array_equal(plate[190:210, 70], rgb[190:210, 70])


def test_cancel_during_tracking_never_advances_scene(runtime, tracker, monkeypatch):
    import threading
    workflow, manager, _ = runtime
    workflow.scene.identity_conditioning = "follow"
    workflow = scenes.save(workflow)
    started, finish = threading.Event(), threading.Event()
    def detect(image, **kwargs):
        started.set()
        finish.wait(4)
        return [tracker[1]]
    monkeypatch.setattr(tracker[0], "detect", detect)

    async def scenario():
        run = await manager.start(workflow.id, workflow.revision)
        task = manager.active[workflow.id, run["id"]].task
        try:
            assert await asyncio.to_thread(started.wait, 3)
            await manager.cancel(workflow.id, run["id"])
            assert runner.gpu_coordinator.current_owner() is not None
        finally:
            finish.set()
        await asyncio.wait_for(task, 4)
        record = runner.read_run(workflow.id, run["id"])
        assert record["status"] == "cancelled" and record["continuity"] is None
        assert runner.gpu_coordinator.current_owner() is None
        assert store.get(workflow.id) == workflow
    asyncio.run(scenario())


def test_character_benchmark_orchestration_without_inference(runtime, tracker, tmp_path, monkeypatch):
    import json
    import runpy
    from services import image_generation
    from services.image_workflows import adapters, addon_models
    _, manager, requests = runtime
    monkeypatch.setattr(runner, "manager", manager)
    monkeypatch.setattr(adapters, "vision_models", lambda: [])
    monkeypatch.setattr(addon_models, "readiness", lambda *_: (True, None))
    monkeypatch.setattr(image_generation.manager, "unload_for_training", lambda: None)
    catalog = runner.provider_catalog()
    for provider in catalog["providers"]:
        provider["models"] = [{"id":"dreamshaper-xl-1-0"}]
    monkeypatch.setattr(runner, "provider_catalog", lambda: catalog)
    script = runpy.run_path(str(Path(__file__).resolve().parents[2] / "scripts/qa-scene-character.py"))
    asyncio.run(script["benchmark"](tmp_path))
    assert len(requests) == 11 and requests[0].source is None
    assert [r.portrait_motion.x for r in requests[1:]] == [shot[0] for shot in script["SHOTS"]]
    assert len(json.loads((tmp_path / "receipts.json").read_text())) == 11
