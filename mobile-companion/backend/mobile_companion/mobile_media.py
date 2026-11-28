"""Phone media jobs use visible Gallery references and existing desktop admission."""
import asyncio
import uuid

from services import image_library, session_store
from services.generation_reference import store_reference
from services.bridge_store import TERMINAL
from services.generation_receipts import generation_receipt
from .mobile_jobs import progress_details


def reference_copies(identities):
    # Resolve again when the ordered job starts, including current visibility.
    from .mobile_api import gallery_items
    visible = {item['id']:item for item in gallery_items()}
    references = []
    for identity in identities:
        item = visible.get(identity)
        if item is None:
            raise ValueError('A selected reference is no longer visible in Gallery.')
        if identity.startswith('session/'):
            value = session_store.get_session_image_by_id(*identity.split('/')[1:])
            if value is None:
                raise ValueError('A selected conversation reference is unavailable.')
            content = value[0]
        else:
            with image_library.LOCK:
                public = next((value for value in image_library.public_index()['images'] if value['id'] == identity.split('/')[1]), None)
                if public is None or public.get('review_only') or public.get('hidden'):
                    raise ValueError('A selected Gallery reference is no longer visible.')
                entry = next((value for value in image_library.read_index()['images'] if value['id'] == identity.split('/')[1]), None)
                if entry is None:
                    raise ValueError('A selected Gallery reference is unavailable.')
                with image_library.image_path(entry).open('rb') as source:
                    content = source.read(64 * 1024 * 1024 + 1)
        if len(content) > 64 * 1024 * 1024:
            raise ValueError('Use a reference image smaller than 64 MB.')
        references.append(store_reference(item['name'],content)['reference'])
    return references


async def run_media(jobs, job):
    spec,identifier = job['payload'],job['id']
    references = await asyncio.to_thread(reference_copies,spec.get('reference_ids',[]))
    desktop_id = uuid.UUID(identifier).hex
    body = {'request_id':desktop_id,'model_id':spec['model'],'prompt':spec['prompt'],
        'negative_prompt':spec['negative_prompt'],'width':spec['width'],'height':spec['height'],
        'steps':spec['steps'],'guidance':spec['guidance_scale'],'seed':spec.get('seed'),
        'references':references,'frames':spec.get('frames',17),'fps':spec.get('fps',16)}
    jobs.store.update('incoming',identifier,desktop_job_id=desktop_id)
    if jobs.store.job('incoming',identifier)['cancel_requested']:
        jobs.store.update('incoming',identifier,status='cancelled');return
    accepted = await jobs.local('/media-generation/jobs','POST',body)
    if accepted.get('id') != desktop_id:
        raise ValueError('Desktop did not retain the submitted request identity.')
    while True:
        if jobs.store.job('incoming',identifier)['cancel_requested']:
            await jobs.local(f'/media-generation/jobs/{desktop_id}/cancel','POST')
        record = await jobs.local(f'/media-generation/jobs/{desktop_id}')
        status = record['status']
        if status not in {'queued','running','cancelling',*TERMINAL}:
            raise ValueError('Desktop returned an unknown generation state.')
        progress = progress_details(record.get('progress') or {})
        total = progress.get('total_steps') or 0
        progress.update(detail=(record.get('progress') or {}).get('phase') or record.get('phase') or 'Waiting for desktop queue',
            percent=100 if status=='completed' else min(100,100*progress.get('step',0)/total) if total else None)
        jobs.store.update('incoming',identifier,status=status,media_kind=record.get('kind','image'),progress=progress,
            submitted_settings=generation_receipt(record.get('request') or body),
            error='Desktop generation failed. Check the desktop model and logs.' if status=='failed' else None)
        if status in TERMINAL:
            jobs.changed();return
        await asyncio.sleep(.5)
