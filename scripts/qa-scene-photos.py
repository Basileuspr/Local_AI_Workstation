"""Opt-in local GPU acceptance for three scene frames from two owned photos.

Requires installed models. Keeps all pictures, generated frames and receipts
outside the repository, with independent application data and offline loading.
Run only when the application has no active GPU jobs.
"""
import argparse
import asyncio
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys
import time

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--photos', type=Path, nargs=2, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--model', default='dreamshaper-xl-1-0')
    parser.add_argument('--steps', type=int, default=24)
    args = parser.parse_args()
    output = args.output.resolve()
    if output.is_relative_to(ROOT.resolve()):
        parser.error('Personal-photo acceptance output must be outside the repository.')
    if any(photo.resolve().is_relative_to(output) for photo in args.photos):
        parser.error('Keep the original photos outside the acceptance output directory.')
    output.mkdir(parents=True, exist_ok=True)
    for key, value in {'LAW_DATA_DIR':output/'app-data', 'LAW_LOG_DIR':output/'logs',
                       'LAW_IMAGE_MANAGER_DIR':output/'catalog', 'LAW_MODELS_DIR':ROOT/'models'}.items():
        os.environ[key] = str(value.resolve())
    os.environ['HF_HUB_OFFLINE'] = '1'
    os.environ['TRANSFORMERS_OFFLINE'] = '1'
    sys.path.insert(0, str(ROOT/'backend'))
    from PIL import Image, ImageOps, ImageStat
    try:
        from pillow_heif import register_heif_opener
        register_heif_opener()
    except ImportError:
        pass  # Standard PNG/JPEG/WebP inputs need no optional HEIF decoder.
    from services.image_workflows import store, scenes, runner, adapters
    from services.image_workflows.contracts import SceneFrameRequest, ScenePatchRequest
    from services.image_workflows.scene_state import SceneState
    from services.image_generation import manager as image_manager, prompt_token_status
    from services.gpu_coordination import gpu_coordinator
    adapters.vision_models = lambda: []

    originals = [hashlib.sha256(photo.read_bytes()).hexdigest() for photo in args.photos]
    workflow = store.create('Reference portrait continuity acceptance', 'scene')
    for index, photo in enumerate(args.photos, 1):
        with Image.open(photo) as original:
            image = ImageOps.exif_transpose(original).convert('RGB')
            image.save(output/f'reference-{index}.png')
        path = output/f'reference-{index}.png'
        workflow = store.add_asset(workflow.id, workflow.revision, path.name, path.read_bytes())
    reference_ids = [asset.id for asset in workflow.assets]
    workflow.scene.identity_asset_ids = reference_ids
    workflow.scene.identity_conditioning = 'ip_adapter'
    workflow.scene.reference_scale = .55
    workflow.scene.model_id = args.model
    workflow.scene.width = workflow.scene.height = 512
    workflow.scene.denoise = .25
    workflow.scene.state = SceneState.model_validate({
        'visual_style':'Natural realistic photograph',
        'character':{'appearance':'adult man with short curly brown hair and a short beard', 'clothing':'plain blue T-shirt'},
        'environment':{'location':'bathroom mirror', 'background':'same walls and mirror as the starting photograph'},
        'camera':{'framing':'waist-up mirror portrait', 'angle':'eye level', 'orientation':'square'},
        'lighting':{'source':'indoor room light', 'intensity':'soft and even'},
        'body':{'stance':'standing', 'gaze':'toward the phone screen'},
        'objects':[{'id':'phone','name':'smartphone','position':'held in front of the torso','contact':'hand holding the phone'}],
        'current_action':'holding the smartphone steadily, relaxed neutral expression',
    })
    workflow.prompt_settings.seed = 424242
    workflow.prompt_settings.steps = args.steps
    workflow.prompt_settings.guidance = 5
    workflow.prompt_settings.negative_prompt = 'distorted face, duplicate person, extra fingers, blurry, text, watermark'
    workflow = scenes.save(workflow)
    receipt = {'model':args.model, 'workflow_id':workflow.id, 'input_sha256':originals, 'reference_ids':reference_ids,
               'prompt_tokens':prompt_token_status(args.model, workflow.prompt_settings.prompt, workflow.prompt_settings.negative_prompt),
               'frames':[], 'status':'running'}
    def write():
        (output/'receipt.json').write_text(json.dumps(receipt, indent=2), encoding='utf-8')
    async def execute():
        nonlocal workflow
        changes = [None, 'holding the smartphone steadily, a subtle closed-mouth smile',
                   'holding the smartphone steadily, subtle closed-mouth smile, chin raised slightly']
        try:
            for index, action in enumerate(changes, 1):
                if action:
                    previous = receipt['frames'][-1]['frame']
                    workflow = scenes.choose_frame(workflow.id, SceneFrameRequest(revision=workflow.revision, frame=previous, action='continue'))
                    workflow = scenes.patch(workflow.id, ScenePatchRequest(revision=workflow.revision, changes={'current_action':action}))
                started = time.monotonic()
                record = await runner.manager.start(workflow.id, workflow.revision)
                last = None
                while record['status'] in runner.ACTIVE:
                    await asyncio.sleep(2)
                    record = runner.read_run(workflow.id, record['id'])
                    current = (record['phase'], record['step'])
                    if current != last:
                        print(json.dumps({'frame':index, 'phase':current[0], 'step':current[1], 'total':record['total_steps']}), flush=True)
                        last = current
                if record['status'] != 'completed':
                    raise RuntimeError(record.get('error') or record['status'])
                result = record['outputs'][0]
                path, metadata = runner.output_path(workflow.id, record['id'], result['id'])
                shutil.copyfile(path, output/f'frame-{index}.png')
                with Image.open(path) as image:
                    image.load()
                    assert image.size == (512,512) and max(ImageStat.Stat(image).stddev) > 3, 'Blank or incorrectly sized frame'
                frame = {'workflow_id':workflow.id, 'job_id':record['id'], 'output_id':result['id']}
                receipt['frames'].append({'frame':frame, 'output':f'frame-{index}.png', 'elapsed_seconds':round(time.monotonic()-started, 2),
                    'scene':workflow.scene.model_dump(), 'prompt':workflow.prompt_settings.prompt, 'run':record, 'sha256':metadata['sha256']})
                assert workflow.scene.identity_asset_ids == reference_ids and record['seed'] == 424242 + index - 1
                write()
                print(json.dumps({'frame':index,'status':'completed','seconds':receipt['frames'][-1]['elapsed_seconds']}), flush=True)
            receipt.update(status='awaiting_visual_review', automated_checks='passed')
        except Exception as exc:
            receipt.update(status='failed', error=str(exc))
            raise
        finally:
            image_manager.unload_for_training()
            receipt['gpu_lease_released'] = gpu_coordinator.current_owner() is None
            receipt['originals_unchanged'] = [hashlib.sha256(photo.read_bytes()).hexdigest() for photo in args.photos] == originals
            write()
    asyncio.run(execute())
    print(json.dumps({'status':receipt['status'], 'output':str(output), 'originals_unchanged':receipt['originals_unchanged']}), flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
