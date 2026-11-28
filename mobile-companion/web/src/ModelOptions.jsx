import {useEffect, useRef, useState} from 'react';
import ResponseLengthControl from '../../../src/components/ResponseLengthControl';
import {modelDefaults, modelProfileKey, normalizeModelProfile, thinkingLabel} from '../../../src/modelProfiles';
import {normalizeResponseLength} from '../../../src/responseBudget';
import ModelGuidance from '../../../src/components/ModelGuidance';

const STORAGE='law-mobile-model-profiles-v1';
export const mobileProfileKey=model=>modelProfileKey(model ? {...model,name:model.id} : null);
export function mobileProfile(model, profiles={}) {
  return normalizeModelProfile(model, profiles[mobileProfileKey(model)]);
}
export function rememberMobileProfile(profiles, model, changes) {
  const key=mobileProfileKey(model);
  if(!key)return profiles;
  const next=normalizeModelProfile(model,{...mobileProfile(model,profiles),...changes});
  return Object.fromEntries([...Object.entries(profiles).filter(([id])=>id!==key),[key,next]].slice(-100));
}
export function mobileChatSubmission(model, prompt, profile) {
  return {model,prompt,output_tokens:profile.responseLength,context_window:profile.contextWindow,think:profile.thinking,
    temperature:profile.temperature,top_p:profile.topP,top_k:profile.topK,repeat_penalty:profile.repeatPenalty};
}
export function useMobileModelProfile(model) {
  const [profiles,setProfiles]=useState(()=>{
    try {const value=JSON.parse(localStorage.getItem(STORAGE)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?Object.fromEntries(Object.entries(value).slice(-100)):{};}
    catch {return {};}
  });
  const legacy=useRef(undefined),key=mobileProfileKey(model);
  if(legacy.current===undefined){try {const raw=localStorage.getItem('law-mobile-output-tokens');legacy.current=raw===null?null:normalizeResponseLength(raw);}catch {legacy.current=null;}}
  useEffect(()=>{
    if(!key||legacy.current===null)return;
    const responseLength=legacy.current;legacy.current=null;
    setProfiles(current=>Object.hasOwn(current,key)?current:rememberMobileProfile(current,model,{responseLength}));
  },[key]);
  useEffect(()=>{try {localStorage.setItem(STORAGE,JSON.stringify(profiles));if(Object.keys(profiles).length)localStorage.removeItem('law-mobile-output-tokens');}catch {/* Settings still work for this session. */}},[profiles]);
  const change=changes=>setProfiles(current=>rememberMobileProfile(current,model,changes));
  const reset=()=>change(normalizeModelProfile(model));
  return [mobileProfile(model,profiles),change,reset];
}

export default function ModelOptions({model,profile,onChange,onReset}) {
  if(!model)return null;
  const defaults=modelDefaults(model),context=profile.contextWindow;
  const windows=[...new Set([context,defaults.maxContext,...[2048,4096,8192,16384,32768,65536,131072,262144].filter(n=>n<=defaults.maxContext)])].sort((a,b)=>a-b);
  return <details className="mobile-response-options"><summary>Model settings · {profile.responseLength>0?`${profile.responseLength.toLocaleString()} response tokens`:'Automatic response size'}</summary>
    <label>Session context<select aria-label="Session context" value={context} onChange={e=>onChange({contextWindow:Number(e.target.value)})}>{windows.map(n=><option key={n} value={n}>{n.toLocaleString()} tokens</option>)}</select></label>
    <label>Thinking<select aria-label="Thinking mode" disabled={!defaults.thinkingChoices.length} value={JSON.stringify(profile.thinking)} onChange={e=>onChange({thinking:JSON.parse(e.target.value)})}>{(defaults.thinkingChoices.length?defaults.thinkingChoices:[null]).map(value=><option key={JSON.stringify(value)} value={JSON.stringify(value)}>{thinkingLabel(value)}</option>)}</select></label>
    <ResponseLengthControl value={profile.responseLength} onChange={responseLength=>onChange({responseLength})} contextWindow={context}/>
    <div className="image-settings-grid">{[['temperature','Temperature',0,2,.05],['topP','Top P',0,1,.05],['topK','Top K',0,1000,1],['repeatPenalty','Repeat penalty',0,2,.05]].map(([key,label,min,max,step])=><label key={key}>{label}<input aria-label={label} type="number" min={min} max={max} step={step} value={profile[key]} onChange={e=>onChange({[key]:Number(e.target.value)})}/></label>)}</div>
    <p className="muted">This phone remembers settings for each installed model version. Larger context windows use more memory. Queued jobs keep the settings submitted with them.</p>
    <button type="button" onClick={onReset}>Reset this model’s settings</button>
    <ModelGuidance model={model} current={profile} onApply={onChange}/>
  </details>;
}
