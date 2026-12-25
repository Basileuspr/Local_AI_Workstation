import {runIsActive} from './imageWorkflow';
import * as api from './imageWorkflowApi';

export function shotFrom(scene) {
  return {action: scene.state.current_action, motion: scene.portrait_motion ?? null,
    ...(scene.body_motion ? {body:scene.body_motion} : {})};
}

export function bodyShots(scene, guideIds) {
  return guideIds.map((guide_asset_id, index) => ({
    action:scene.state.current_action, motion:null,
    body:{...scene.body_motion, guide_asset_id, face_visible:index === 0 && scene.body_motion.face_visible},
  }));
}

// Keep one run in flight. The backend owns the reference, comparison and
// revision-checked promotion, even if the renderer closes during a run.
export async function generateSequence(workflow, shots, control, events) {
  for (const [index, shot] of shots.entries()) {
    if (control.stopped || control.detached) break;
    if (workflow.scene.identity_conditioning !== 'follow') throw new Error('Enable character following first.');
    events.progress(index + 1, shots.length);
    const scene = workflow.scene;
    if (scene.state.current_action !== shot.action || scene.portrait_motion !== shot.motion ||
        (scene.body_motion ?? null) !== (shot.body ?? null)) {
      workflow = await api.save({...workflow, scene:{...scene, portrait_motion:shot.motion, body_motion:shot.body ?? null,
        state:{...scene.state, current_action:shot.action}}});
      events.saved(workflow);
    }
    if (control.stopped || control.detached) break;
    let record = await api.execute(workflow);
    control.record = record;
    events.run(record);
    if (control.stopped && runIsActive(record)) await api.stop(workflow.id, record.id);
    while (runIsActive(record)) {
      await new Promise(resolve => setTimeout(resolve, 900));
      if (control.detached) return;
      record = await api.runState(workflow.id, record.id);
      events.run(record);
    }
    control.record = null;
    const check = record.continuity;
    if (record.status !== 'completed' || !check?.revision || !['anchored', 'matched'].includes(check.status)) break;
    const next = await api.get(workflow.id);
    if (next.revision !== check.revision || next.scene?.parent_frame?.job_id !== record.id) {
      throw new Error('The scene changed during the sequence. Reload the saved scene to continue.');
    }
    workflow = next;
    events.saved(workflow);
    events.advanced();
  }
}
