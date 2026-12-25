"""Opt-in, offline GPU test of a generated portrait and ten continuous shots.

Use a fresh output folder outside the checkout with no other GPU jobs running.
Inspect the entire output sequence independently. Passing the lineage checks
below alone says nothing about visual success.
"""
import argparse
import asyncio
import json
import os
from pathlib import Path
import shutil
import sys
import time

ROOT = Path(__file__).resolve().parents[1]

# Absolute targets set before visual review. Positive offsets go right/down.
SHOTS = [
    (48, 0, 0, 1, "shifting right"),
    (48, 44, 9, 1, "ducking and tilting her head clockwise"),
    (-18, 46, 9, 1, "moving left, head still tilted"),
    (-54, 64, -8, 1, "leaning farther left while tilting the other way"),
    (-54, 70, -8, 1.14, "leaning closer to camera"),
    (4, 67, 4, 1.14, "moving back to center, tilting clockwise"),
    (48, 42, 4, 1, "pulling back diagonally to the right"),
    (48, 10, -7, 1, "rising up, head tilted to the left"),
    (-30, 34, -7, 1, "sweeping left and dipping down"),
    (0, 0, 0, 1, "returning upright to the original mark"),
]


async def benchmark(output):
    from services.gpu_coordination import gpu_coordinator
    from services.image_generation import manager
    from services.image_workflows import adapters, runner, scenes, store
    from services.image_workflows.scene_state import PortraitMotion, SceneState

    adapters.vision_models = lambda: []  # No vision chat model is needed.
    workflow = store.create("Mira Vale at the harbor", "scene")
    scene = workflow.scene
    scene.model_id = "dreamshaper-xl-1-0"
    scene.width, scene.height = 832, 768
    scene.identity_conditioning = "follow"
    scene.state = SceneState.model_validate({
        "visual_style": "cinematic 3D animated feature film, semi-realistic stylized portrait, beautiful soft lighting",
        "character": {"appearance": "one young adult woman, short copper red bob with bangs, large green eyes, freckles",
                      "clothing": "yellow raincoat and teal scarf"},
        "environment": {"location": "seaside harbor at sunset, distant lighthouse"},
        "camera": {"framing": "chest up, facing camera"},
    })
    settings = workflow.prompt_settings
    settings.steps, settings.guidance, settings.seed = 26, 5.5, 61274
    settings.negative_prompt = "text, signature, watermark, blurry, cropped face, multiple people, deformed, photograph, child"
    receipts = []

    async def generate(draft, number):
        draft = scenes.save(draft)
        start = time.monotonic()
        run = await runner.manager.start(draft.id, draft.revision)
        await runner.manager.active[draft.id, run["id"]].task
        run = runner.read_run(draft.id, run["id"])
        if run["status"] != "completed":
            raise RuntimeError(run.get("error") or run["status"])
        path, metadata = runner.output_path(draft.id, run["id"], run["outputs"][0]["id"])
        shutil.copyfile(path, output / f"{number:02}.png")
        receipts.append({"frame": number, "elapsed": round(time.monotonic() - start, 2),
                         "scene": draft.scene.model_dump(), "settings": draft.prompt_settings.model_dump(), "run": run})
        (output / "receipts.json").write_text(json.dumps(receipts, indent=2), encoding="utf-8")
        print(number, run["continuity"], flush=True)
        if run["continuity"]["status"] != ("matched" if number else "anchored"):
            raise RuntimeError("Continuity held for review. All completed images have been retained.")
        current = store.get(draft.id)
        assert current.scene.source_asset_id == metadata["sha256"]
        assert current.scene.parent_frame.output_id == metadata["id"]
        assert current.prompt_settings.seed == run["seed"] + 1
        assert gpu_coordinator.current_owner() is None
        if number:
            details = run["stage_results"][0]["metadata"]
            assert details["conditioning_applied"] and details["reference_sha256"] == [anchor]
        return current

    try:
        (output / "targets.json").write_text(json.dumps(SHOTS, indent=2), encoding="utf-8")
        workflow = await generate(workflow, 0)
        anchor = workflow.scene.source_asset_id
        workflow.scene.reference_scale, workflow.scene.denoise = .52, .30
        workflow.scene.state = SceneState.model_validate({
            "visual_style": "cinematic 3D animated feature, semi-realistic",
            "character": {"appearance": "adult woman, copper bob, bangs, hazel eyes, freckles",
                          "clothing": "yellow raincoat, teal turtleneck"},
            "environment": {"location": "harbor at dusk, boat and pier, orange rim light"},
        })
        settings = workflow.prompt_settings
        settings.steps, settings.guidance = 24, 5
        settings.negative_prompt = "blurry, text, duplicate, double outline, deformed, extra eyes, watermark"
        for number, (x, y, tilt, scale, action) in enumerate(SHOTS, 1):
            assert workflow.scene.identity_asset_ids == [anchor]
            workflow.scene.portrait_motion = PortraitMotion(x=x, y=y, tilt=tilt, scale=scale)
            workflow.scene.state.current_action = action
            workflow = await generate(workflow, number)
        print("Lineage checks passed. Review all ten transitions against the reference and the preceding frame.")
    finally:
        manager.unload_for_training()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    output = parser.parse_args().output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        parser.error("Choose a new folder outside the repository.")
    output.mkdir(parents=True)
    for key, folder in {"LAW_DATA_DIR": output / "app-data", "LAW_LOG_DIR": output / "logs",
                        "LAW_IMAGE_MANAGER_DIR": output / "catalog", "LAW_MODELS_DIR": ROOT / "models"}.items():
        os.environ[key] = str(folder)
    os.environ["HF_HUB_OFFLINE"] = os.environ["TRANSFORMERS_OFFLINE"] = "1"
    sys.path.insert(0, str(ROOT / "backend"))
    asyncio.run(benchmark(output))


if __name__ == "__main__":
    main()
