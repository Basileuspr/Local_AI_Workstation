import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import {guidanceFor,guidancePatch,modelGuides,workflowGuidance,applyWorkflowGuidance} from '../../src/modelGuidance';
import ModelGuidance,{ModelGuideLibrary} from '../../src/components/ModelGuidance';
import {reducer} from '../../src/useStore';
import {modelProfileKey} from '../../src/modelProfiles';

const qwen={name:'qwen3.5:9b',digest:'6488c96fa5fa-fixture',context_length:8192,trained_context_length:32768,capabilities:['thinking']};
const recipe=(model,kind,index=0,context={})=>{
  const entry=guidanceFor(model,kind);
  return guidancePatch(entry,entry.presets[index],{kind,model,...context});
};

it('covers the reviewed inventory with evidence and no generation action in the library',()=>{
  expect(modelGuides).toHaveLength(27);
  expect(modelGuides.reduce((sum,item)=>sum+item.presets.length,0)).toBe(63);
  for(const item of modelGuides)for(const source of item.sources||[])expect(new URL(source.url).protocol).toBe('https:');
  expect(renderToStaticMarkup(<ModelGuideLibrary/>)).not.toContain('Apply preset');
  expect(guidanceFor({name:'unreviewed:latest'},'chat')).toBeNull();
  expect(renderToStaticMarkup(<ModelGuidance model={{name:'unreviewed:latest'}}/>)).toBe('');
});

it('does not change live values while constructing or rendering a preview',()=>{
  const current={contextWindow:16384,responseLength:1537,thinking:false,temperature:.31,systemPrompt:'Keep this instruction',toolIds:['tool']};
  const before=JSON.stringify(current);
  const changes=recipe(qwen,'chat',1,{current}).changes;
  renderToStaticMarkup(<ModelGuidance model={qwen} current={current} onApply={()=>{throw Error('Preview must not apply');}}/>);
  expect(JSON.stringify(current)).toBe(before);
  expect(changes).toMatchObject({contextWindow:8192,responseLength:4096,thinking:true,temperature:1,repeatPenalty:1});
  expect(changes).not.toHaveProperty('systemPrompt');
  expect(changes).not.toHaveProperty('toolIds');
});

it('applies chat settings atomically to the selected installed version and preserves the system prompt',()=>{
  let state=reducer({models:[qwen],modelProfiles:{},selectedModel:'',systemPrompt:'Keep this instruction',activeCustomProfileId:'saved'}, {type:'SET_SELECTED_MODEL',payload:qwen.name});
  state={...state,activeCustomProfileId:'saved'};
  const patch=recipe(qwen,'chat',1,{current:state}).changes;
  const next=reducer(state,{type:'APPLY_MODEL_SETTINGS',modelKey:modelProfileKey(qwen),payload:{...patch,systemPrompt:'Replace',selectedModel:'other'}});
  expect(next).toMatchObject({...patch,numPredict:4096,systemPrompt:'Keep this instruction',selectedModel:qwen.name,activeCustomProfileId:''});
  expect(next.modelProfiles[modelProfileKey(qwen)]).toMatchObject(patch);
  expect(reducer(next,{type:'APPLY_MODEL_SETTINGS',modelKey:'stale',payload:patch})).toBe(next);
});

it('bounds a reviewed chat preset to live limits and does not invent unsupported thinking modes',()=>{
  const model={...qwen,digest:'new-version',trained_context_length:4096,context_length:4096,capabilities:[]};
  const result=recipe(model,'chat',1,{current:{thinking:null}});
  expect(result.changes).toMatchObject({contextWindow:4096,responseLength:2048});
  expect(result.changes).not.toHaveProperty('thinking');
  expect(result.notes.join(' ')).toContain('differs from the reviewed version');
});

it('uses regular DreamShaper steps, preserves prompts, and rejects a preset beyond current size limits',()=>{
  const model={id:'dreamshaper-xl-1-0',dimension_multiple:8};
  const result=recipe(model,'image');
  expect(result.changes).toEqual({steps:25,guidanceScale:5.5,seed:42,allowLongWait:false,width:1024,height:1024});
  const blocked=recipe(model,'image',0,{resolutionLimits:{min_side:256,standard_max_side:768}});
  expect(blocked.changes).toEqual({});expect(blocked.error).toContain('dimensions');
  const verbo=recipe({id:'verboa-image-1.0-nf4',dimension_multiple:16},'image',1);
  expect(verbo.changes).toMatchObject({width:848,height:1264,steps:8,guidanceScale:2,negativePrompt:''});
});

it('respects Turbo fixed scheduling and translates each Wan expert step count',()=>{
  expect(recipe({id:'qwen-image-2.1-turbo-q4',kind:'image',fixed_steps:8},'media').changes).toMatchObject({steps:8,guidance:1,negative:''});
  expect(recipe({id:'qwen-image-2.1-turbo-q4',kind:'image',fixed_steps:4},'media').error).toContain('fixed step');
  expect(recipe({id:'wan2.2-i2v-14b-uncensored',kind:'video'},'media').changes).toMatchObject({steps:20,guidance:3.5,frames:17,fps:16});
});

it('maps workflow influence independently and leaves all asset identities intact',()=>{
  const entry=workflowGuidance({provider_slot:'local-sdxl-ip-adapter'});
  const result=guidancePatch(entry,entry.presets[1],{kind:'workflow'});
  expect(result.changes).toEqual({steps:30,guidance_scale:5.5,strength:.3,reference_scale:.6});
  const workflow={prompt_settings:{prompt:'Keep',steps:10,guidance:3,seed:9},stages:[{id:'first',reference_asset_ids:['owned']},{id:'second'}]};
  const applied=applyWorkflowGuidance(workflow,'first',result.changes);
  expect(applied.prompt_settings).toEqual({prompt:'Keep',steps:30,guidance:5.5,seed:9});
  expect(applied.stages[0]).toEqual({id:'first',reference_asset_ids:['owned'],strength:.3,reference_scale:.6});
  expect(applied.stages[1]).toBe(workflow.stages[1]);
  expect(workflow.prompt_settings.steps).toBe(10);
  const upscale=workflowGuidance({provider_slot:'local-realesrgan'});
  expect(guidancePatch(upscale,upscale.presets[1],{kind:'workflow'}).changes).toEqual({upscale_factor:4});
});

it('applies only exposed audio controls without changing language, recordings, text or transcripts',()=>{
  expect(recipe('omnivoice','voice',1).changes).toEqual({acceleration:'cpu'});
  expect(recipe('qwen3-tts','voice',1).changes).toEqual({acceleration:'cpu'});
  expect(recipe('chatterbox-turbo','voice').changes).toEqual({acceleration:'auto',language:'English'});
  expect(recipe('turbo','transcription',1).changes).toEqual({acceleration:'cpu',cpuAssistance:'light',diarize:false});
});
