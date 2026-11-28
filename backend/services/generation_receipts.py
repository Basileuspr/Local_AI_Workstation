"""Small immutable display receipts; never expose prompts or file references."""
import math

NUMBERS = ('width', 'height', 'steps', 'guidance_scale', 'guidance', 'seed',
           'frames', 'fps', 'strength', 'reference_scale', 'control_scale',
           'upscale_factor', 'lora_scale')


def generation_receipt(request):
    result = {key: value for key in NUMBERS if type(value := request.get(key)) in (int, float) and math.isfinite(value)}
    if 'seed' in request and request['seed'] is None:
        result['seed'] = None
    for key in ('model_id', 'lora_id', 'operation', 'provider_slot'):
        if isinstance(request.get(key), str) and request[key]:
            result[key] = request[key][:200]
    for key in ('long_prompt', 'allow_long_wait'):
        if type(request.get(key)) is bool:
            result[key] = request[key]
    return result


def workflow_receipts(workflow, seed):
    receipts = []
    for index, stage in enumerate(workflow['stages']):
        operation = stage['operation']
        values = {key: stage.get(key) for key in ('model_id', 'operation', 'provider_slot')}
        if operation == 'upscale':
            values['upscale_factor'] = stage['upscale_factor']
        elif operation != 'describe':
            values.update({key: stage.get(key) for key in ('width', 'height', 'allow_long_wait')})
            values.update({key: workflow['prompt_settings'][key] for key in ('steps', 'guidance')})
            values['seed'] = (seed + index) % 2**32
            if operation in ('img2img', 'inpaint', 'controlnet', 'multi_reference'):
                values['strength'] = stage['strength']
            if operation == 'controlnet':
                values['control_scale'] = stage['control_scale']
            if operation == 'multi_reference':
                values['reference_scale'] = stage['reference_scale']
        receipts.append(dict(stage_id=stage['id'], **generation_receipt(values)))
    return receipts
