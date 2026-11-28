import './galleryLiveBackend';
import React from 'react';
import {createRoot} from 'react-dom/client';
import App from '../../src/App';
import {invalidatePolling} from '../../src/polling';
import '../../src/styles.css';
import '../../media-manager/frontend/organizer.js';
import '../../media-manager/frontend/organizer.css';
import {releaseVideo} from '../../media-manager/frontend/navigation';
import VideoViewer from '../../src/components/VideoViewer';

const previousFetch=window.fetch;
const imageBlob=async()=>{
  const canvas=document.createElement('canvas');canvas.width=64;canvas.height=48;
  const context=canvas.getContext('2d');context.fillStyle='#4687ac';context.fillRect(0,0,64,48);
  return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
};
window.fetch=async(input,options={})=>{
  const url=new URL(typeof input==='string'?input:input.url,location.href);
  if (/\/images\/by-id\//.test(url.pathname) || /\/media-generation\/jobs\/.+\/output/.test(url.pathname))return new Response(await imageBlob(),{headers:{'Content-Type':'image/png'}});
  if (url.pathname==='/sessions/coexistence-chat/images')return new Response(JSON.stringify({images:[]}),{headers:{'Content-Type':'application/json'}});
  return previousFetch(input,options);
};
const qa=window.navigationQA={
  async files(names){return Promise.all(names.map(async name=>new File([await imageBlob()],name,{type:'image/png'})));},
  completeTask(index){
    const generation=workspaceCoexistenceQA.generation,task=generation.tasks[index];
    Object.assign(task,{status:'completed',result:{url:`/sessions/fixture/images/by-id/message/${task.request_id}`,filename:`Batch ${index+1}.png`,
      session_id:'fixture',message_id:'message',image_id:task.request_id,
      request_id:task.request_id,batch_id:qa.batchId,seed:index}});
    galleryQA.sessionImages.push({...task.result,id:`fixture:message:${task.request_id}`,name:task.result.filename});
    generation.snapshot_sequence++;invalidatePolling('image-tasks');
  },
  media(){
    galleryQA.media=[1,2].map(n=>({id:String(n).repeat(32),kind:'image',status:'completed',name:`Qwen ${n}`,url:`/media-generation/jobs/${String(n).repeat(32)}/output`,request:{seed:n,prompt:`Image ${n}`}}));
    invalidatePolling('media-jobs');
  },
  videoDialog(){
    const host=document.createElement('div');document.body.append(host);
    const root=createRoot(host);
    const render=(selectedId='one',active=true)=>root.render(<VideoViewer videos={qa.videoUrls.slice(0,2).map((url,index)=>({id:index?'two':'one',name:`Generated ${index+1}`,url}))}
      selectedId={selectedId} active={active} onSelect={id=>render(id)} onClose={()=>{qa.videoClosed=true;root.unmount();host.remove();}}/>);
    qa.renderVideo=render;render();
  },
  async videos(){
    const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
    const context=canvas.getContext('2d'), stream=canvas.captureStream(10), recorder=new MediaRecorder(stream,{mimeType:'video/webm'}),chunks=[];
    const blob=await new Promise(resolve=>{recorder.ondataavailable=e=>chunks.push(e.data);recorder.onstop=()=>resolve(new Blob(chunks,{type:'video/webm'}));recorder.start();let tick=0;const timer=setInterval(()=>{context.fillStyle=++tick%2?'#5588aa':'#cc8844';context.fillRect(0,0,160,90);if(tick===12){clearInterval(timer);recorder.stop();stream.getTracks().forEach(track=>track.stop());}},100);});
    const urls=[1,2,3,4].map(()=>URL.createObjectURL(blob));
    qa.videoUrls=urls;
    const ui=document.createElement('media-organizer');ui.initialized=true;
    Object.assign(ui,{data:{uiRunId:'scan',run:{},records:urls.map((url,index)=>({RecordId:String(index+1),OriginalFilename:`Video ${index+1}`,CurrentPath:`video-${index+1}.webm`,Available:true,Duration:index+1,CustomFolderId:index===3?'other':'chosen'}))},
      filters:{folder:'chosen',order:'duration-asc'},grouping:'none',limit:1,selected:new Set(),
      adapter:{mediaUrl:(_run,id)=>urls[Number(id)-1],captureUrl:id=>urls[Number(id)-1],reveal:async()=>{},revealCapture:async()=>{}},
      bindItemActions(){},applyRotations(){},identity(){return '';},itemActions(){return '';}});
    ui.innerHTML='<dialog class="mo-dialog" id="mo-detail"></dialog>';
    ui.querySelector('dialog').addEventListener('close',()=>{releaseVideo(ui.querySelector('video'));ui.querySelector('dialog').innerHTML='';ui.detailGroup=null;});
    document.body.append(ui);qa.organizer=ui;ui.showDetail('1');
  },
};
const fetchWithImages=window.fetch;
window.fetch=async(input,options={})=>{
  if(String(input).includes('/image-generation/tasks') && options.method==='POST'){
    const body=JSON.parse(options.body);qa.batchId=body.batch_id;
    await fetchWithImages(input,options);
    const generation=workspaceCoexistenceQA.generation;
    for(const task of generation.tasks){const index=body.requests.findIndex(item=>item.request_id===task.request_id);if(index>=0)Object.assign(task,{batch_id:body.batch_id,batch_index:index,batch_count:body.requests.length});}
    return new Response(JSON.stringify(generation),{headers:{'Content-Type':'application/json'}});
  }
  return fetchWithImages(input,options);
};
createRoot(document.getElementById('root')).render(<React.StrictMode><App/></React.StrictMode>);
