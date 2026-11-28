"""Explicit isolated real-model benchmark worker; commands arrive on stdin."""
import hashlib
import json
import os
from pathlib import Path
import sys
import time

root=Path(__file__).resolve().parents[1]
output=Path(sys.argv[1]).resolve()
if output.is_relative_to(root):raise ValueError('Keep benchmark data outside the repository.')
output.mkdir(parents=True,exist_ok=True)
for key,directory in {'LAW_DATA_DIR':'data','LAW_LOG_DIR':'logs','LAW_IMAGE_MANAGER_DIR':'catalog'}.items():os.environ[key]=str(output/directory)
os.environ['LAW_MODELS_DIR']=str(root/'models')
os.environ['HF_HUB_OFFLINE']='1';os.environ['TRANSFORMERS_OFFLINE']='1'
sys.path.insert(0,str(root/'backend'))
from PIL import Image
import psutil
from services.image_generation import manager,OUTPUT_DIR
from services.gpu_coordination import gpu_coordinator

print(json.dumps({'ready':True}),flush=True)
try:
    for line in sys.stdin:
        command=json.loads(line)
        if command.get('action')=='stop':break
        started=time.perf_counter()
        result=manager.generate(model_id='dreamshaper-xl-1-0',prompt='A ceramic blue teapot on a wooden table, soft morning window light, detailed product photograph',negative_prompt='blur, distortion',width=512,height=512,steps=24,guidance_scale=5,seed=7654321)
        with Image.open(OUTPUT_DIR/result['filename']) as image:
            image.load();pixel_hash=hashlib.sha256(image.tobytes()).hexdigest()
        record={'case':command['case'],'elapsed_seconds':round(time.perf_counter()-started,4),
                'generation_seconds':result['generation_seconds'],'stage_seconds':result['stage_seconds'],
                'peak_vram_bytes':result['peak_vram_bytes'],'rss_bytes':psutil.Process().memory_info().rss,
                'pixel_sha256':pixel_hash,'gpu_lease_released':gpu_coordinator.current_owner() is None,
                'settings':{key:result['generation_recipe'][key] for key in ['model_id','width','height','steps','guidance_scale','seed']}}
        print(json.dumps(record),flush=True)
finally:
    manager.unload_for_training()
