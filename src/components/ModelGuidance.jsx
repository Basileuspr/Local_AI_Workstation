import {useId,useState} from 'react';
import {guideHelp,guideLabels,guideReviewDate,guidanceFor,guidancePatch,modelGuides,settingLabel,settingValue} from '../modelGuidance';
import './ModelGuidance.css';

function GuideEvidence({entry,preset}) {
  return <><p className="model-guide-basis">{entry.basis}</p><p><strong>Engine:</strong> {entry.engine}</p><p>{preset.reason}</p>
    <details><summary>What these settings mean</summary><dl>{Object.entries(preset.values).map(([key,value])=><div key={key}><dt>{guideLabels[key]||key}: {String(value)}</dt><dd>{entry.help?.[key]||guideHelp[key]||'Follow the controls available for this task.'}</dd></div>)}</dl></details>
    {!!entry.notes?.length&&<details><summary>Model and engine notes</summary><ul>{entry.notes.map(note=><li key={note}>{note}</li>)}</ul></details>}
    {!!entry.sources?.length&&<p className="model-guide-sources">{entry.sources.map(source=><a key={source.url} href={source.url} target="_blank" rel="noopener noreferrer">{source.label}</a>)}</p>}
  </>;
}

export default function ModelGuidance({model,kind='chat',entry:specified,current,resolutionLimits,onApply,disabled=false,applicationNote}) {
  const entry=specified||guidanceFor(model,kind),id=useId();
  const [choice,setChoice]=useState(null),[applied,setApplied]=useState(null);
  if(!entry)return null;
  const index=choice?.id===entry.id?choice.index:0,preset=entry.presets[index]||entry.presets[0];
  const {changes,notes,error}=guidancePatch(entry,preset,{kind,model,current,resolutionLimits});
  const fields=Object.entries(changes);
  return <details className="model-guidance"><summary>Model settings guide · {entry.name}</summary>
    <p>{entry.purpose}</p><p className="model-guide-scope">Starting recipes, not a measured optimum. Previewing keeps your settings; Apply changes only the listed controls.</p>
    {applicationNote&&<p>{applicationNote}</p>}
    <label htmlFor={id}>Preset<select id={id} aria-label={`${entry.name} preset`} value={index} onChange={event=>{setChoice({id:entry.id,index:Number(event.target.value)});setApplied(null);}}>{entry.presets.map((item,i)=><option key={item.label} value={i}>{item.label}</option>)}</select></label>
    <GuideEvidence entry={entry} preset={preset}/>
    {!!fields.length&&<><p><strong>Apply will set:</strong></p><dl className="model-guide-changes">{fields.map(([key,value])=><div key={key}><dt>{settingLabel(key)}</dt><dd>{settingValue(value)}</dd></div>)}</dl></>}
    {notes.map(note=><p key={note} role="status">{note}</p>)}
    {error&&<p role="alert">{error}</p>}
    {onApply&&<button type="button" disabled={disabled||!!error||!fields.length} onClick={()=>{onApply(changes);setApplied({id:entry.id,label:preset.label});}}>Apply preset</button>}
    {applied?.id===entry.id&&<p role="status">Applied {applied.label}.</p>}
  </details>;
}

export function ModelGuideLibrary() {
  const [selected,setSelected]=useState(modelGuides[0].id),[index,setIndex]=useState(0),id=useId();
  const entry=modelGuides.find(item=>item.id===selected),preset=entry.presets[index]||entry.presets[0];
  return <details className="model-guidance model-guide-library"><summary>Browse all model guides</summary>
    <p>27 reviewed model entries and 63 starting recipes. This library is read-only; apply supported presets beside the selected model in its workspace. Supporting analysis and embedding models have no generative preset to apply.</p>
    <label htmlFor={id}>Model guide<select id={id} aria-label="Model guide" value={selected} onChange={event=>{setSelected(event.target.value);setIndex(0);}}>{modelGuides.map(model=><option key={model.id} value={model.id}>{model.group} · {model.name}</option>)}</select></label>
    <p>{entry.purpose}</p><label>Recipe<select aria-label="Guide recipe" value={index} onChange={event=>setIndex(Number(event.target.value))}>{entry.presets.map((item,i)=><option key={item.label} value={i}>{item.label}</option>)}</select></label>
    <GuideEvidence entry={entry} preset={preset}/><small>Guide reviewed {guideReviewDate}. Local budgets are starting suggestions. Current availability and limits come from each workspace.</small>
  </details>;
}
