import {ratioLabel} from './imageDimensions';

const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const shown=value=>number(value)===null?'Not recorded':String(value);
export function generationReceipt(value={},kind='image') {
  const data=value.generation_recipe||value.generationRecipe||value.submitted_settings||value.request||value;
  const operation=data.operation;
  const generative=!['upscale','describe'].includes(operation);
  const width=number(data.width),height=number(data.height);
  const size=width>0&&height>0?`${width} × ${height} · ${ratioLabel(width,height)}`:'Not recorded';
  const model=data.model_id||data.model||value.model_id||'Not recorded';
  const steps=shown(data.steps),guidance=shown(data.guidance_scale??data.guidance);
  const stepLabel=model==='wan2.2-i2v-14b-uncensored'?'steps per expert':'steps';
  const rows=[['Model',model]];
  if(data.provider_slot)rows.push(['Provider',data.provider_slot]);
  if(operation)rows.push(['Operation',operation.replaceAll('_',' ')]);
  if(generative) {
    rows.push(['Steps'+(model==='wan2.2-i2v-14b-uncensored'?' per expert':''),steps],['Guidance',guidance],['Resolution / aspect',size]);
    rows.push(['Seed',data.seed===null||data.seed===-1?'Random at generation':shown(data.seed)]);
  }
  for(const [key,label] of [['strength','Change strength'],['reference_scale','Reference influence'],['control_scale','Control influence'],['upscale_factor','Enlargement']]) {
    if(number(data[key])!==null)rows.push([label,String(data[key])+(key==='upscale_factor'?'×':'')]);
  }
  if(data.lora_id)rows.push(['LoRA',data.lora_id],['LoRA strength',shown(data.lora_scale)]);
  for(const [key,label] of [['long_prompt','Long prompts'],['allow_long_wait','Longer waits']])if(typeof data[key]==='boolean')rows.push([label,data[key]?'On':'Off']);
  const video=kind==='video'||value.kind==='video'||model.startsWith('wan2.2-');
  if(video){
    rows.push(['Frames',shown(data.frames)],['FPS',shown(data.fps)]);
    rows.push(['Planned duration',number(data.frames)>0&&number(data.fps)>0?`${(data.frames/data.fps).toFixed(2)} s (frames ÷ FPS)`:'Not recorded']);
  }
  return {rows,summary:generative?`${model} · ${steps} ${stepLabel} · guidance ${guidance} · ${size}`:`${data.provider_slot||model} · ${operation}`};
}
