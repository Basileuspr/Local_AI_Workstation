import {useEffect,useState} from 'react';
import useFreshResource from './useFreshResource';
import {mediaUrl} from './api';
import SettingHint from '../../../src/components/SettingHint';
import ModelGuidance from '../../../src/components/ModelGuidance';

export const defaultMediaSettings={modelId:'',prompt:'',negativePrompt:'',width:512,height:512,steps:20,guidance:5,seed:'',frames:17,fps:16,referenceIds:[]};
export function mobileMediaSubmission(settings,catalog) {
  const model=catalog.models.find(item=>item.id===settings.modelId);
  if(!model?.ready||!catalog.ready)throw Error('Choose an available desktop image/video model.');
  const maxRefs=model.kind==='video'?1:4,multiple=model.kind==='video'?16:32;
  if(!settings.prompt.trim())throw Error('Describe the image or motion.');
  if(settings.referenceIds.length>maxRefs||(model.reference_mode==='required'&&!settings.referenceIds.length))throw Error(model.reference_mode==='required'?'Choose one reference image.':`Choose at most ${maxRefs} reference images.`);
  const width=Number(settings.width),height=Number(settings.height),steps=Number(settings.steps),guidance=Number(settings.guidance);
  if(![width,height].every(n=>Number.isInteger(n)&&n>=256&&n<=1536&&n%multiple===0)||model.kind==='video'&&width*height>832*832)throw Error(`Use supported dimensions in multiples of ${multiple}; video is limited to 832 × 832 pixels of area.`);
  if(!Number.isInteger(steps)||steps<1||steps>100||model.fixed_steps&&steps!==model.fixed_steps||!Number.isFinite(guidance)||guidance<1||guidance>20)throw Error('Check this model’s steps and guidance.');
  const frames=Number(settings.frames),fps=Number(settings.fps),frameMultiple=model.family==='wan2.2-5b'?8:4;
  if(model.kind==='video'&&(!Number.isInteger(frames)||frames<9||frames>81||(frames-1)%frameMultiple||!Number.isInteger(fps)||fps<8||fps>30))throw Error(`Use a frame count of ${frameMultiple}n + 1 and 8–30 frames per second.`);
  const seed=settings.seed===''?null:Number(settings.seed);
  if(seed!==null&&(!Number.isInteger(seed)||seed<0||seed>2147483647))throw Error('Use a seed from 0 to 2147483647, or leave it blank.');
  return {model:model.id,prompt:settings.prompt,negative_prompt:settings.negativePrompt,width,height,steps,guidance_scale:guidance,seed,frames,fps,reference_ids:[...settings.referenceIds]};
}

export default function MediaGenerationForm({settings,onChange,catalog,disabled,online,onSubmit,onOpenJobs}) {
  const [error,setError]=useState('');
  const gallery=useFreshResource('/api/gallery?limit=48',{enabled:online,interval:5000});
  const models=catalog.models||[],model=models.find(item=>item.id===settings.modelId);
  const images=gallery.value?.images||[],maxRefs=model?.kind==='video'?1:4;
  const missing=settings.referenceIds.some(id=>!images.some(item=>item.id===id));
  function selectModel(id){const selected=models.find(item=>item.id===id);onChange({modelId:id,...(selected?{steps:selected.steps||20,guidance:selected.guidance||5}:{})});}
  useEffect(()=>{if(!settings.modelId){const first=models.find(item=>item.ready);if(first)selectModel(first.id);}},[models,settings.modelId]);
  async function submit(event){event.preventDefault();setError('');try {await onSubmit(mobileMediaSubmission(settings,catalog));}catch(failure){setError(failure.message);}}
  return <section className="generation media-generation panel"><h2>Reference images & video</h2>
    <p className="muted">Use saved Gallery images as references. Your desktop performs generation; review and download the result from Jobs.</p>
    <form onSubmit={submit}><fieldset disabled={disabled}>
      <label>Model<select aria-label="Media model" value={settings.modelId} onChange={e=>selectModel(e.target.value)}><option value="">Choose a model</option>{models.map(item=><option key={item.id} value={item.id} disabled={!item.ready}>{item.name}{!item.ready?' · unavailable':''}</option>)}</select></label>
      {(!catalog.ready||!models.some(item=>item.ready))&&<p className="muted">This pipeline is unavailable. Check installed models and the media runtime on the desktop.</p>}
      <ModelGuidance kind="media" model={model} current={settings} disabled={disabled} onApply={({negative,...values})=>onChange({...values,...(negative!==undefined?{negativePrompt:negative}:{})})}/>
      <label>{model?.kind==='video'?'Motion prompt':'Image prompt'}<textarea aria-label="Media prompt" rows={4} maxLength={12000} value={settings.prompt} onChange={e=>onChange({prompt:e.target.value})}/></label>
      <label>Negative prompt<textarea aria-label="Media negative prompt" rows={2} maxLength={12000} value={settings.negativePrompt} onChange={e=>onChange({negativePrompt:e.target.value})}/></label>
      <details><summary>Gallery references · {settings.referenceIds.length} selected</summary>
        <p className="muted">Choose {maxRefs===1?'one image':'up to four images'} from the newest 48 visible saved images. Hidden and locked images cannot be used.</p>
        {gallery.error&&<p role="alert">Gallery is unavailable. Reconnect to choose references.</p>}
        {missing&&<p role="alert">A selected reference is no longer visible. Clear references and choose again.</p>}
        <div className="media-reference-grid">{images.map(item=><label key={item.id}><input type="checkbox" checked={settings.referenceIds.includes(item.id)} disabled={!settings.referenceIds.includes(item.id)&&settings.referenceIds.length>=maxRefs} onChange={e=>onChange({referenceIds:e.target.checked?[...settings.referenceIds,item.id]:settings.referenceIds.filter(id=>id!==item.id)})}/><img loading="lazy" src={mediaUrl(item.url)+'?thumbnail=true'} alt=""/><span>{item.name}</span></label>)}</div>
        {!!settings.referenceIds.length&&<button type="button" onClick={()=>onChange({referenceIds:[]})}>Clear references</button>}
      </details>
      <div className="image-settings-grid">{[['width','Width',256,1536,model?.kind==='video'?16:32],['height','Height',256,1536,model?.kind==='video'?16:32],['steps','Steps',1,100,1],['guidance','Guidance',1,20,.1],['seed','Seed',0,2147483647,1],...(model?.kind==='video'?[['frames','Frames',9,81,model.family==='wan2.2-5b'?8:4],['fps','Frames per second',8,30,1]]:[])].map(([key,label,min,max,step])=><label key={key}>{label}<input aria-label={`Media ${label.toLowerCase()}`} type="number" min={min} max={max} step={step} disabled={key==='steps'&&!!model?.fixed_steps} value={settings[key]} onChange={e=>onChange({[key]:e.target.value})}/><SettingHint setting={label} model={model}/></label>)}</div>
      <p className="muted">A blank seed chooses a new seed. Larger videos can take substantially longer. Leaving the page does not stop an accepted job.</p>
      {error&&<p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={!model?.ready||!catalog.ready||!settings.prompt.trim()||missing}>Generate {model?.kind==='video'?'video':'reference image'}</button>
      <button type="button" onClick={onOpenJobs}>View jobs</button>
    </fieldset></form>
  </section>;
}
