import catalog from './modelGuidanceData.json';
import {modelDefaults, normalizeModelProfile} from './modelProfiles';
import {imageSizeLimits, MAX_IMAGE_STEPS, MAX_IMAGE_GUIDANCE} from './imageGenerationLimits';

export const modelGuides=catalog.models;
export const guideReviewDate=catalog.reviewed;
export const guideLabels=catalog.labels;
export const guideHelp=catalog.help;
const byId=Object.fromEntries(modelGuides.map(model=>[model.id,model]));
const imageIds={
  'dreamshaper-xl-1-0':'dreamshaper','heartsync-nsfw-uncensored':'heartsync',
  'wai-nsfw-illustrious-sdxl-v150':'wai','verboa-image-1.0-nf4':'verboa',
};
const mediaIds={'qwen-image-2.1-turbo-q4':'qwen-image','wan2.2-ti2v-5b-q4':'wan5','wan2.2-i2v-14b-uncensored':'wan14'};
const voiceIds={'omnivoice':'omni','chatterbox-turbo':'chatterbox','qwen3-tts':'qwen-tts','qwen3-tts-0.6b':'qwen-tts'};
const providerIds={'local-sdxl-controlnet':'controlnet','local-sdxl-ip-adapter':'ipadapter','local-realesrgan':'esrgan'};

export function guidanceFor(model,kind='chat') {
  const id=typeof model==='string'?model:kind==='chat'?model?.name||model?.id:model?.id||model?.name;
  if(!id)return null;
  if(kind==='chat')return modelGuides.find(item=>item.tag===id)||null;
  if(kind==='image')return byId[imageIds[id]]||null;
  if(kind==='media')return byId[mediaIds[id]]||null;
  if(kind==='voice')return byId[voiceIds[id]]||null;
  if(kind==='transcription')return byId['whisper-'+id]||null;
  return null;
}
export function workflowGuidance(stage) {
  return byId[providerIds[stage.provider_slot]]||guidanceFor(stage.model_id,'image');
}

export function applyWorkflowGuidance(workflow,stageId,values) {
  const {steps,guidance_scale,seed,negative_prompt,...stageValues}=values;
  return {...workflow,stages:workflow.stages.map(stage=>stage.id===stageId?{...stage,...stageValues}:stage),
    prompt_settings:{...workflow.prompt_settings,...(steps!==undefined?{steps}:{}),
      ...(guidance_scale!==undefined?{guidance:guidance_scale}:{}),...(seed!==undefined?{seed}:{}),
      ...(negative_prompt!==undefined?{negative_prompt}:{})}};
}

const numeric=value=>typeof value==='number'?value:typeof value==='string'&&/^\d+(?:\.\d+)?(?: per expert|×)?$/.test(value)?parseFloat(value):null;
const thinkingValue={Off:false,On:true,Low:'low',Medium:'medium',High:'high'};

// Only controls owned by the receiving workspace can enter the patch. Positive prompts,
// model selection, files, templates, tools and saved jobs are never copied.
export function guidancePatch(entry,preset,{kind,model,current={},resolutionLimits}={}) {
  const changes={},notes=[];
  if(!entry||!preset)return {changes,notes,error:''};
  const values=preset.values;
  const put=(source,target,min,max)=>{
    const number=numeric(values[source]);
    if(number!==null&&Number.isFinite(number)&&number>=min&&number<=max)changes[target]=number;
  };
  if(kind==='chat') {
    for(const [source,target,min,max] of [['context','contextWindow',512,262144],['output','responseLength',1,32768],
      ['temperature','temperature',0,2],['topP','topP',0,1],['topK','topK',0,1000],['repeat','repeatPenalty',0,2]])put(source,target,min,max);
    if(Object.hasOwn(thinkingValue,values.thinking)) {
      const requested=thinkingValue[values.thinking];
      if(modelDefaults(model).thinkingChoices.includes(requested))changes.thinking=requested;
      else notes.push('This model does not expose that thinking mode; its current mode is retained.');
    }
    const normalized=normalizeModelProfile(model,{...current,...changes});
    for(const key of Object.keys(changes)) {
      if(normalized[key]!==changes[key])notes.push(`${settingLabel(key)} is bounded by this model’s current context and response limits.`);
      changes[key]=normalized[key];
    }
    if(entry.digest&&model?.digest&&!model.digest.startsWith(entry.digest))notes.push('This installed model version differs from the reviewed version. Treat these values as a starting experiment.');
  } else if(['image','media','workflow'].includes(kind)) {
    const workflow=kind==='workflow',media=kind==='media';
    put('steps','steps',1,media?100:MAX_IMAGE_STEPS);
    put('guidance',workflow?'guidance_scale':media?'guidance':'guidanceScale',1,media?20:MAX_IMAGE_GUIDANCE);
    put('seed','seed',0,2147483647);
    if(workflow) {
      put('strength','strength',0,1);put('control','control_scale',0,2);
      put('influence','reference_scale',0,1.5);put('factor','upscale_factor',2,4);
    }
    if(values.wait==='Off'&&!media)changes[workflow?'allow_long_wait':'allowLongWait']=false;
    // An explicit blank negative prompt is part of Verboa/Qwen recipes. Other
    // text advice is explanatory; it must not replace a user's actual prompt.
    if(typeof values.negative==='string'&&values.negative.startsWith('Blank'))changes[workflow?'negative_prompt':media?'negative':'negativePrompt']='';
    const size=typeof values.size==='string'&&values.size.match(/^(\d+)\s*[×x]\s*(\d+)$/);
    if(size) {
      const width=Number(size[1]),height=Number(size[2]);
      const limits=media?{min:128,max:1536}:imageSizeLimits(false,resolutionLimits);
      const multiple=media?(model?.kind==='video'?16:32):model?.dimension_multiple||8;
      if([width,height].some(value=>value<limits.min||value>limits.max||value%multiple!==0)||media&&model?.kind==='video'&&width*height>832*832)
        return {changes:{},notes,error:'This preset’s dimensions exceed the current model or hardware limits. Choose a smaller preset.'};
      changes.width=width;changes.height=height;
    }
    if(media) {
      put('frames','frames',9,81);put('fps','fps',8,30);
      if(model?.fixed_steps&&changes.steps!==undefined&&changes.steps!==model.fixed_steps)
        return {changes:{},notes,error:'This model requires a different fixed step schedule. Use its current controls.'};
    }
  } else if(kind==='voice'||kind==='transcription') {
    if(values.processing==='Auto')changes.acceleration='auto';
    if(values.processing==='CPU only')changes.acceleration='cpu';
    if(kind==='voice'&&values.language==='English')changes.language='English';
    if(kind==='transcription') {
      if(['Auto','Light','Balanced'].includes(values.cpu))changes.cpuAssistance=values.cpu.toLowerCase();
      if(values.diarize==='Off')changes.diarize=false;
    }
  }
  return {changes,notes,error:''};
}

const settingLabels={contextWindow:'Session context',responseLength:'Response cap',thinking:'Thinking',repeatPenalty:'Repeat penalty',
  guidanceScale:'Guidance',guidance_scale:'Guidance',negativePrompt:'Negative prompt',negative_prompt:'Negative prompt',negative:'Negative prompt',
  allowLongWait:'Allow long wait',allow_long_wait:'Allow long wait',reference_scale:'Reference influence',control_scale:'Control influence',
  upscale_factor:'Output enlargement',acceleration:'Processing',cpuAssistance:'CPU assistance',diarize:'Speaker separation',topP:'Top P',topK:'Top K'};
export const settingLabel=key=>settingLabels[key]||key.charAt(0).toUpperCase()+key.slice(1);
export const settingValue=value=>value===false?'Off':value===true?'On':value===''?'Clear to blank':String(value);
