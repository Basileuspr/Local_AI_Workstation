import React from 'react';
import {createRoot} from 'react-dom/client';
import SceneStudio from '../../src/components/SceneStudio';
import {SCENE_FIELDS} from '../../src/sceneState';
import '../../src/styles.css';

const state={errors:[],saves:[],submissions:[],uploads:[]};window.sceneQA=state;
window.addEventListener('error',event=>state.errors.push(event.message));
window.addEventListener('unhandledrejection',event=>state.errors.push(String(event.reason)));
const visibleState=Object.fromEntries(SCENE_FIELDS.map(([group,,fields])=>[group,Object.fromEntries(fields.map(([key])=>[key,'']))]));
let workflow={id:'a'.repeat(32),name:'Reference continuity',revision:1,mode:'scene',assets:[],stages:[],scene_notes:'',
  scene:{state:{...visibleState,current_action:'A man holds a phone',visual_style:'Natural photograph',objects:[]},identity_asset_ids:[],identity_conditioning:'off',reference_scale:.6,continuation_seed:'advance',source_asset_id:null,parent_frame:null,model_id:'test',width:512,height:512,allow_long_wait:false,denoise:.25},
  prompt_settings:{prompt:'A man holds a phone',negative_prompt:'',seed:42,steps:24,guidance:5}};
workflow=JSON.parse(sessionStorage.getItem('scene-qa-server')||'null')||workflow;
Object.defineProperty(state,'workflow',{get:()=>workflow});
const blobs=new Map(JSON.parse(sessionStorage.getItem('scene-qa-blobs')||'[]').map(([key,bytes])=>[key,new Uint8Array(bytes)]));
const save=()=>sessionStorage.setItem('scene-qa-server',JSON.stringify(workflow));
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
const catalog={providers:['local-sdxl','local-sdxl-ip-adapter'].map(id=>({id,available:true,models:[{id:'test',name:'Installed SDXL'}]}))};
state.makeFiles=async()=>{
  const files=[];
  for(const color of ['steelblue','goldenrod']){
    const canvas=document.createElement('canvas');canvas.width=canvas.height=32;
    const context=canvas.getContext('2d');context.fillStyle=color;context.fillRect(0,0,32,32);
    files.push(new File([await new Promise(resolve=>canvas.toBlob(resolve))],`${color}.png`,{type:'image/png'}));
  }
  return files;
};
window.fetch=async(url,options={})=>{
  const pathname=new URL(url,location.href).pathname,method=options.method||'GET';
  if(pathname==='/image-workflows/capabilities')return response(catalog);
  if(pathname==='/image-workflows'&&method==='POST')return response(workflow);
  if(pathname==='/image-workflows')return response({workflows:[workflow]});
  if(pathname==='/faces/characters')return response({characters:[]});
  if(pathname==='/image-workflows/scene-planner/models')return response({models:[]});
  if(pathname.endsWith('/scene/plans'))return response({plans:[]});
  if(pathname.endsWith('/scene/frames'))return response({frames:[],warnings:[]});
  if(pathname.endsWith('/jobs'))return response({jobs:[]});
  if(pathname.endsWith('/image-vault/status'))return response({locked:false,hidden_hashes:[]});
  if(pathname.includes('/assets/'))return new Response(blobs.get(pathname.split('/').at(-1)),{headers:{'Content-Type':'image/png'}});
  if(pathname.endsWith('/assets')&&method==='POST'){
    if(Number(options.body.get('revision'))!==workflow.revision)return response({detail:'Stale upload revision'},409);
    const file=options.body.get('file'),bytes=await file.arrayBuffer();
    const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');
    blobs.set(id,new Uint8Array(bytes));state.uploads.push(id);
    sessionStorage.setItem('scene-qa-blobs',JSON.stringify([...blobs].map(([key,value])=>[key,Array.from(value)])));
    const {width,height}=await createImageBitmap(file);
    workflow={...workflow,revision:workflow.revision+1,assets:[...workflow.assets.filter(a=>a.id!==id),{id,name:file.name,width,height,suffix:'.png'}]};
    save();
    return response(workflow);
  }
  if(pathname.endsWith('/execute')){
    const body=JSON.parse(options.body);
    if(body.revision!==workflow.revision)return response({detail:'Stale generation revision'},409);
    state.submissions.push(structuredClone(workflow));
    if(workflow.scene.identity_conditioning==='follow'){
      const id=String(state.submissions.length).padStart(32,'0');
      state.run={id,workflow_id:workflow.id,status:'running',phase:'Synthetic generation',total_steps:1};
      return response(state.run);
    }
    return response({id:'b'.repeat(32),workflow_id:workflow.id,status:'completed',phase:'Synthetic run completed',total_steps:0});
  }
  if(pathname.endsWith('/run')&&state.run){
    const run=state.run;
    state.run=null;
    if(state.hold)return response({...run,status:'completed',continuity:{status:'held',message:'Weak match'}});
    const source=run.id.repeat(2), revision=workflow.revision+1;
    blobs.set(source,blobs.get(workflow.scene.identity_asset_ids[0]));
    workflow={...workflow,revision,assets:[...workflow.assets,{id:source,name:'Synthetic frame'}],
      scene:{...workflow.scene,source_asset_id:source,parent_frame:{job_id:run.id,output_id:run.id}}};
    save();
    return response({...run,status:'completed',continuity:{status:'matched',revision,message:'Matched',similarity:.81}});
  }
  if(pathname===`/image-workflows/${workflow.id}`){
    if(method==='PUT'){
      const body=JSON.parse(options.body);
      if(body.revision!==workflow.revision)return response({detail:'Stale save revision'},409);
      workflow={...workflow,...body,revision:workflow.revision+1};state.saves.push(structuredClone(workflow));save();
    }
    return response(workflow);
  }
  throw new Error(`Unexpected fixture request: ${method} ${pathname}`);
};
createRoot(document.getElementById('root')).render(<SceneStudio active/>);
