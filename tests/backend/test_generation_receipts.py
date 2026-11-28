import json

from services.generation_receipts import generation_receipt, workflow_receipts
from services.image_tasks import ImageTask
from services.image_workflows.contracts import RunRecord


def test_task_receipt_is_a_safe_copy_and_does_not_expose_paths_or_references():
    request = dict(request_id='one', session_id='chat', prompt='private prompt', model_id='local-model',
                   steps=25, guidance_scale=5.5, width=768, height=512, seed=None,
                   source_image_ref='private reference', output_dir='private path')
    task = ImageTask('client', request, None, 0, 1)
    receipt = task.snapshot()['submitted_settings']
    assert receipt == dict(model_id='local-model', steps=25, guidance_scale=5.5, width=768, height=512, seed=None)
    receipt['steps'] = 99
    assert request['steps'] == 25
    assert 'private' not in json.dumps(receipt)
    assert generation_receipt(dict(steps=float('inf'), guidance=True, seed=0)) == {'seed':0}


def test_workflow_receipts_use_original_snapshot_shared_values_and_each_effective_seed():
    workflow = {'prompt_settings':dict(steps=30, guidance=5.5, seed=-1, prompt='private'), 'stages':[
        dict(id='one',operation='multi_reference',model_id='model',provider_slot='adapter',width=512,height=768,
             strength=.3,reference_scale=.6,allow_long_wait=False,reference_asset_ids=['private']),
        dict(id='two',operation='upscale',provider_slot='local-realesrgan',upscale_factor=2),
        dict(id='three',operation='img2img',model_id='model',width=512,height=512,strength=.2),
    ]}
    receipt = workflow_receipts(workflow, 4294967295)
    assert receipt[0]['steps'] == 30 and receipt[0]['seed'] == 4294967295
    assert receipt[0]['reference_scale'] == .6 and receipt[0]['strength'] == .3
    assert receipt[1] == dict(stage_id='two',operation='upscale',provider_slot='local-realesrgan',upscale_factor=2)
    assert receipt[2]['seed'] == 1
    workflow['prompt_settings']['steps'] = 90
    assert receipt[0]['steps'] == 30
    assert 'private' not in json.dumps(receipt)


def test_legacy_workflow_runs_remain_readable_without_fabricated_receipts():
    record = RunRecord(id='a'*32,workflow_id='b'*32,request_id='a'*32,status='completed',
                       created_at='old',updated_at='old',seed=1,stage_count=1)
    assert record.submitted_settings == []
