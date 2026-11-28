import React,{useEffect,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {StoreProvider,useStore,useDispatch} from '../../src/useStore';
import ModelProfileControls from '../../src/components/ModelProfileControls';
import ImageSettingsControls from '../../src/components/ImageSettingsControls';
import LocalMediaGeneration from '../../src/components/LocalMediaGeneration';
import ModelGuidance,{ModelGuideLibrary} from '../../src/components/ModelGuidance';
import '../../src/styles.css';
import './modelGuidance.css';

const models=[{name:'qwen3.5:9b',digest:'6488c96fa5fa-fixture',context_length:8192,trained_context_length:32768,capabilities:['thinking']},
  {name:'mistral:latest',digest:'6577803aa9a0-fixture',context_length:4096,trained_context_length:32768}];
const mediaModels=[{id:'qwen-image-2.1-turbo-q4',name:'Qwen Image',kind:'image',ready:true,steps:8,fixed_steps:8,guidance:1},
  {id:'wan2.2-i2v-14b-uncensored',name:'Wan 14B',kind:'video',family:'wan2.2-14b',ready:true,steps:20,guidance:3.5,reference_mode:'required'}];
window.guidanceQA={posts:[],errors:[]};
window.addEventListener('error',event=>window.guidanceQA.errors.push(event.message));
window.addEventListener('unhandledrejection',event=>window.guidanceQA.errors.push(String(event.reason)));
window.fetch=async(input,options={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.href);
  if(options.method&&options.method!=='GET')window.guidanceQA.posts.push(url.pathname);
  const value=url.pathname==='/media-generation/models'?{models:mediaModels,runtime_ready:true}:url.pathname==='/media-generation/jobs'?{jobs:[]}:{ok:true};
  return new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
};
function ChatCase(){
  const state=useStore(),dispatch=useDispatch();
  useEffect(()=>{dispatch({type:'SET_MODELS',payload:models});dispatch({type:'SET_SELECTED_MODEL',payload:models[0].name});dispatch({type:'SET_PARAM',key:'systemPrompt',value:'Retain my system instruction'});},[]);
  useEffect(()=>{window.guidanceQA.chat=state;},[state]);
  return <section id="chat" className="case"><h2>Chat controls</h2><label>Fixture model<select aria-label="Fixture chat model" value={state.selectedModel} onChange={event=>dispatch({type:'SET_SELECTED_MODEL',payload:event.target.value})}>{models.map(item=><option key={item.name}>{item.name}</option>)}</select></label><ModelProfileControls/></section>;
}
function ImageCase(){
  const [settings,setSettings]=useState({modelId:'dreamshaper-xl-1-0',width:512,height:512,steps:17,guidanceScale:4,seed:99,prompt:'Keep this composition',negativePrompt:'Keep this exclusion',allowLongWait:false});
  useEffect(()=>{window.guidanceQA.image=settings;},[settings]);
  const model={id:settings.modelId,dimension_multiple:settings.modelId.startsWith('verboa')?16:8};
  return <section id="image" className="case"><h2>Image controls</h2><label>Fixture image model<select aria-label="Fixture image model" value={settings.modelId} onChange={event=>setSettings(value=>({...value,modelId:event.target.value}))}><option value="dreamshaper-xl-1-0">DreamShaper XL 1.0</option><option value="verboa-image-1.0-nf4">Verboa Image</option></select></label><ImageSettingsControls model={model} settings={settings} onChange={value=>setSettings(current=>({...current,...value}))}/></section>;
}
function AudioCase(){
  const [settings,setSettings]=useState({acceleration:'auto',cpuAssistance:'balanced',diarize:true,language:'French',text:'Keep transcript',file:'fixture.wav'});
  useEffect(()=>{window.guidanceQA.audio=settings;},[settings]);
  return <section id="audio" className="case"><h2>Audio preset boundary</h2><ModelGuidance model="turbo" kind="transcription" current={settings} onApply={changes=>setSettings(value=>({...value,...changes}))}/></section>;
}
createRoot(document.getElementById('root')).render(<StoreProvider><main className="guidance-fixture"><h1>Model settings</h1><ChatCase/><ImageCase/><section id="media" className="case"><LocalMediaGeneration/></section><AudioCase/><section id="library" className="case"><ModelGuideLibrary/></section></main></StoreProvider>);
