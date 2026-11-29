import React,{useState,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import ImageMagic from '../../src/components/ImageMagic';
import {checkMagicGeometry} from '../../scripts/qa-image-magic-browser';
import {renderMask} from '../../src/imageMask';
import '../../src/styles.css';
import '../../src/components/ImageEditor.css';
import './automaticMasks.css';

const qa=window.maskQA={errors:[],uploads:[],requests:0,delay:false,fail:false,aborted:false,checkMagicGeometry,renderMask};
window.addEventListener('error',e=>qa.errors.push(e.message));
const json=(value,options)=>Response.json(value,options);
async function image(width,height,color){const canvas=new OffscreenCanvas(width,height);const ctx=canvas.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,width,height);return canvas.convertToBlob({type:'image/png'});}
let project;
window.fetch=async(url,options={})=>{
  const path=new URL(url,location.href).pathname;
  if(path.endsWith('/capabilities'))return json({automatic_masks:{available:true},providers:[{id:'local-sdxl',available:true,models:[{id:'fixture',name:'Fixture'}]}]});
  if(path.endsWith('/automatic-mask')){
    qa.requests++;qa.input=options.body.get('file');
    if(qa.delay)await new Promise((resolve,reject)=>{qa.releaseMask=resolve;options.signal.addEventListener('abort',()=>{qa.aborted=true;if(!qa.ignoreAbort)reject(new DOMException('Aborted','AbortError'));},{once:true});});
    if(qa.fail)return json({detail:'Fixture model unavailable'},{status:422});
    const canvas=new OffscreenCanvas(320,320),ctx=canvas.getContext('2d');ctx.fillStyle='black';ctx.fillRect(0,0,320,320);ctx.fillStyle='white';ctx.fillRect(80,80,160,160);
    return new Response(await canvas.convertToBlob({type:'image/png'}));
  }
  if(path.endsWith('/image-workflows')){project={id:'fixture',revision:0,assets:[],prompt_settings:{},stages:[]};return json(project);}
  if(path.endsWith('/assets')){
    const file=options.body.get('file');qa.uploads.push(file);
    const id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()))].map(n=>n.toString(16).padStart(2,'0')).join('');
    project={...project,revision:project.revision+1,assets:[...project.assets,{id}]};return json(project);
  }
  if(options.method==='PUT'){project={...JSON.parse(options.body),id:'fixture',revision:project.revision+1};qa.saved=project;return json(project);}
  if(path.endsWith('/execute'))return json({id:'run',status:'completed',outputs:[{id:'output'}]});
  if(path.endsWith('/outputs/output')){const stage=project.stages[0];return new Response(await image(stage.width,stage.height,'#c86428'));}
  throw Error('Unexpected fixture request '+path);
};
function Fixture(){
  const [source,setSource]=useState(null),[busy,setBusy]=useState(false);
  async function replace(){const blob=await image(320,160,'#285078');setSource({blob,width:320,height:160,url:URL.createObjectURL(blob)});}
  useEffect(()=>{replace();},[]);
  useEffect(()=>()=>{if(source)URL.revokeObjectURL(source.url);},[source]);
  qa.replace=replace;qa.busy=busy;qa.source=source;
  return <main><h1>Automatic selection</h1>{source&&<ImageMagic session={source} imageSize={source} preview={source.url} getSource={async()=>source} onBusy={setBusy} onAccept={async file=>{qa.accepted=file;}}/>}</main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
