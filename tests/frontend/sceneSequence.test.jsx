import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {afterEach, expect, it, vi} from 'vitest';
import {bodyShots, generateSequence, shotFrom} from '../../src/sceneSequence';
import {sceneDraftFromAnalysis} from '../../src/sceneIteration';
import SceneContinuity, {ContinuityResult} from '../../src/components/SceneContinuity';
import * as api from '../../src/imageWorkflowApi';

vi.mock('../../src/imageWorkflowApi', () => ({
  save:vi.fn(), get:vi.fn(), execute:vi.fn(), stop:vi.fn(), runState:vi.fn(),
}));

afterEach(() => { vi.resetAllMocks(); vi.useRealTimers(); });
const motion = {x:44, y:12, tilt:-7, scale:1.1};
const asset = {id:'source', name:'Harbor', width:832, height:768};
function setup() {
  let draft = sceneDraftFromAnalysis({id:'scene', revision:1, assets:[asset]}, null, 'local', true);
  const events = {advanced:vi.fn(), run:vi.fn(), saved:vi.fn(), progress:vi.fn()};
  api.save.mockImplementation(async value => (draft = {...value, revision:value.revision + 1}));
  api.execute.mockImplementation(async value => {
    const id = `job-${value.revision}`;
    draft = {...value, revision:value.revision + 1, scene:{...value.scene, parent_frame:{job_id:id},
      source_asset_id:`output-${id}`}};
    return {id, status:'completed', continuity:{status:'matched', revision:draft.revision}};
  });
  api.get.mockImplementation(async () => draft);
  const shots = [{action:'Dips', motion}, {action:'Rises', motion:null}];
  return {events, shots, draft};
}

it('starts following from a generated image without a vision pass and displays movement choices', () => {
  const {draft} = setup();
  expect(draft.scene).toMatchObject({source_asset_id:'source', identity_asset_ids:['source'],
    identity_conditioning:'follow', state:{}, model_id:'local'});
  expect(shotFrom({...draft.scene, state:{current_action:'Lean'}, portrait_motion:motion})).toEqual({action:'Lean',motion});
  const html = renderToStaticMarkup(<SceneContinuity scene={{...draft.scene,portrait_motion:motion}} ready/>);
  expect(html).toContain('Guide portrait movement');
  expect(html).toContain('Add current shot');
  expect(renderToStaticMarkup(<ContinuityResult check={{status:'held',message:'No clear face'}}/>)).toContain('Review needed');
});

it('uses only server-promoted sources for the next shot and keeps the anchor throughout', async () => {
  const {draft, events, shots} = setup();
  await generateSequence(draft, shots, {}, events);
  expect(api.execute).toHaveBeenCalledTimes(2);
  const [one, two] = api.execute.mock.calls.map(([value]) => value);
  expect(one.scene.portrait_motion).toEqual(motion);
  expect(two.revision).toBe(4);
  expect(two.scene).toMatchObject({state:{current_action:'Rises'}, source_asset_id:'output-job-2',
    identity_asset_ids:['source'], portrait_motion:null});
  expect(events.advanced).toHaveBeenCalledTimes(2);
});

it('queues one guide per shot with the same plate and uses the promoted subject on turns', async () => {
  const {draft, events} = setup();
  const scene = {...draft.scene, body_motion:{plate_asset_id:'pier', guide_asset_id:'front', face_visible:true}};
  const shots = bodyShots(scene, ['front','profile','back']);
  expect(shots[0]).toEqual(shotFrom(scene));
  expect(shots.map(s => s.body.face_visible)).toEqual([true,false,false]);
  await generateSequence({...draft, scene}, shots, {}, events);
  const sent = api.execute.mock.calls.map(([value]) => value.scene);
  expect(sent.map(s => s.body_motion.guide_asset_id)).toEqual(['front','profile','back']);
  expect(sent.every(s => s.body_motion.plate_asset_id === 'pier' && !s.portrait_motion)).toBe(true);
  expect(sent[1].source_asset_id).toContain('output-job-');
  expect(sent[2].source_asset_id).not.toBe(sent[1].source_asset_id);
  expect(sent[2].identity_asset_ids).toEqual(['source']);
  const html = renderToStaticMarkup(<SceneContinuity scene={scene} ready/>);
  expect(html).toContain('Guide full-body movement');
  expect(html).toContain('Pose guides');
  const feedback = renderToStaticMarkup(<ContinuityResult check={{status:'matched', appearance_similarity:.81}}/>);
  expect(feedback).toContain('Appearance similarity 0.810');
  expect(feedback).not.toContain('Face similarity');
});

it.each([{status:'completed',continuity:{status:'held'}}, {status:'cancelled'}, {status:'failed'}, {status:'completed'}])(
  'stops without consuming a shot when no source was promoted (%j)', async result => {
    const {draft, events, shots} = setup();
    api.execute.mockResolvedValueOnce(result);
    await generateSequence(draft, shots, {}, events);
    expect(events.advanced).not.toHaveBeenCalled();
    expect(api.execute).toHaveBeenCalledTimes(1);
    expect(api.get).not.toHaveBeenCalled();
  });

it('never overwrites a revised draft when the result arrived late', async () => {
  const {draft, events, shots} = setup();
  api.get.mockResolvedValueOnce({...draft, revision:99});
  await expect(generateSequence(draft, shots, {}, events)).rejects.toThrow('scene changed');
  expect(api.execute).toHaveBeenCalledTimes(1);
  expect(events.advanced).not.toHaveBeenCalled();
});

it('honors stop during submission even before a run ID is known', async () => {
  vi.useFakeTimers();
  const {draft, events, shots} = setup(), control = {};
  api.execute.mockImplementationOnce(async () => {
    control.stopped = true;
    return {id:'pending', status:'queued'};
  });
  api.runState.mockResolvedValueOnce({status:'cancelled'});
  const work = generateSequence(draft, shots, control, events);
  await vi.runAllTimersAsync();
  await work;
  expect(api.stop).toHaveBeenCalledWith('scene', 'pending');
  expect(api.execute).toHaveBeenCalledTimes(1);
});
