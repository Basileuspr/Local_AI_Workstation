import React from 'react';
import {expect,it} from 'vitest';
import {renderToStaticMarkup} from 'react-dom/server';
import {generationReceipt} from '../../src/generationReceipt';
import GenerationReceipt from '../../src/components/GenerationReceipt';
import {activeImageTasks,restoreImageTaskHistory} from '../../src/imageTaskState';
import {settingHint,batchHint} from '../../src/settingHints';

it('uses a saved recipe instead of later live values and keeps seed zero',()=>{
  const recipe={model_id:'dreamshaper-xl-1-0',width:768,height:512,steps:25,guidance_scale:5.5,seed:0};
  const value={steps:80,width:1024,generation_recipe:recipe};
  const receipt=generationReceipt(value);
  expect(receipt.summary).toContain('25 steps · guidance 5.5 · 768 × 512 · 3:2');
  expect(receipt.rows).toContainEqual(['Seed','0']);
  expect(recipe.steps).toBe(25);
  expect(generationReceipt({generationRecipe:recipe}).summary).toBe(receipt.summary);
});
it('labels missing historical values instead of filling them from current defaults',()=>{
  const receipt=generationReceipt({width:512,height:512,seed:12});
  expect(receipt.rows).toContainEqual(['Steps','Not recorded']);
  expect(receipt.rows).toContainEqual(['Guidance','Not recorded']);
  expect(receipt.summary).not.toContain('24 steps');
});
it('records video frames, playback FPS and planned duration, including expert semantics',()=>{
  const receipt=generationReceipt({kind:'video',request:{model_id:'wan2.2-i2v-14b-uncensored',steps:20,guidance:3.5,frames:17,fps:16,width:512,height:512,seed:null}});
  expect(receipt.rows).toContainEqual(['Steps per expert','20']);
  expect(receipt.summary).toContain('20 steps per expert');
  expect(receipt.rows).toContainEqual(['Planned duration','1.06 s (frames ÷ FPS)']);
  expect(receipt.rows).toContainEqual(['Seed','Random at generation']);
});
it('does not invent sampling settings for upscalers and never renders private arbitrary fields',()=>{
  const value={operation:'upscale',provider_slot:'local-realesrgan',upscale_factor:2,prompt:'private prompt',output_dir:'private path',references:['private reference']};
  const html=renderToStaticMarkup(<GenerationReceipt value={value}/>);
  expect(html).toContain('2×');expect(html).not.toContain('Steps');expect(html).not.toContain('private');
});
it('retains each submitted receipt when reconnecting to an active image batch',()=>{
  const tasks=[1,2].map(n=>({request_id:String(n),status:'queued',submitted_settings:{steps:20+n,seed:n}}));
  expect(activeImageTasks(tasks).map(task=>task.submitted_settings.steps)).toEqual([21,22]);
  const restored=restoreImageTaskHistory(tasks.map((task,index)=>({...task,batch_id:'batch',batch_index:index,batch_count:2,status:index?'failed':'cancelled'})));
  expect(restored.batch.slots.map(slot=>slot.submitted_settings.steps)).toEqual([21,22]);
  expect(restored.batch.slots.map(slot=>slot.status)).toEqual(['stopped','failed']);
});
it('explains model-specific schedules and distinguishes seed changes from increasing an effect',()=>{
  expect(settingHint('steps',{id:'qwen-image-2.1-turbo-q4'})).toContain('fixed 8-step');
  expect(settingHint('Steps',{id:'wan2.2-i2v-14b-uncensored'})).toContain('two experts');
  expect(settingHint('Frames per second')).toContain('does not create extra frames');
  expect(batchHint('seed')).toContain('not a steadily increasing visual effect');
  for(const key of ['seed','steps','guidanceScale','loraScale']) {
    expect(batchHint(key)).toContain('negative increments decrease it');
    expect(batchHint(key)).toContain('zero keeps it fixed');
  }
});
