import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import ModelOptions,{mobileProfile,mobileProfileKey,rememberMobileProfile,mobileChatSubmission} from '../../web/src/ModelOptions';

const model={id:'local',digest:'version-one',context_length:8192,chat_profile:{contextWindow:8192,maxContext:32768,thinkingChoices:[false,true],thinking:false}};
it('remembers each model and exact installed version without applying another profile',()=>{
  const profiles=rememberMobileProfile({},model,{contextWindow:16384,thinking:true,responseLength:4096,temperature:.35});
  expect(mobileProfile(model,profiles)).toMatchObject({contextWindow:16384,thinking:true,responseLength:4096,temperature:.35});
  const changed={...model,digest:'version-two'};
  expect(mobileProfileKey(changed)).not.toBe(mobileProfileKey(model));
  expect(mobileProfile(changed,profiles)).toMatchObject({contextWindow:8192,thinking:false,temperature:.7});
  expect(mobileProfile({...model,id:'other'},profiles).responseLength).toBe(1024);
});
it('bounds context and output and snapshots all selected settings in a submission',()=>{
  const saved=rememberMobileProfile({},model,{contextWindow:999999,responseLength:32768,topK:2000,thinking:'unsupported'});
  const profile=mobileProfile(model,saved),payload=mobileChatSubmission(model.id,'Hello',profile);
  expect(profile.contextWindow).toBe(32768);expect(profile.topK).toBe(1000);expect(profile.thinking).toBe(false);
  expect(payload).toMatchObject({model:'local',prompt:'Hello',context_window:32768,think:false,top_k:1000});
  expect(payload.output_tokens).toBeGreaterThan(0);expect(payload.output_tokens).toBeLessThan(32768);
  expect(Object.keys(payload).sort()).toEqual(['model','prompt','output_tokens','context_window','think','temperature','top_p','top_k','repeat_penalty'].sort());
});
it('offers context, thinking, response and sampling controls with a per-model reset',()=>{
  const html=renderToStaticMarkup(<ModelOptions model={model} profile={mobileProfile(model)} onChange={()=>{}} onReset={()=>{}}/>);
  for(const label of ['Session context','Thinking mode','Temperature','Top P','Top K','Repeat penalty','Reset this model'])expect(html).toContain(label);
});
