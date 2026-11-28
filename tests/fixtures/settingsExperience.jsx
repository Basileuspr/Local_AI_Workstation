import React,{useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import EmojiPicker from '../../src/components/EmojiPicker';
import SettingHint from '../../src/components/SettingHint';
import ImageSettingsControls from '../../src/components/ImageSettingsControls';
import ImageBatchControls from '../../src/components/ImageBatchControls';
import GenerationReceipt,{WorkflowReceipts} from '../../src/components/GenerationReceipt';
import {imageRequest} from '../../src/chatImageGeneration';
import '../../src/styles.css';
import './settingsExperience.css';

const qa=window.receiptQA={errors:[]};
window.addEventListener('error',event=>qa.errors.push(event.message));
function Fixture(){
  const [settings,setSettings]=useState({modelId:'dreamshaper-xl-1-0',prompt:'Synthetic photo',negativePrompt:'',width:768,height:512,steps:25,guidanceScale:5.5,seed:0});
  const [saved,setSaved]=useState(imageRequest(settings,'first')),[batch,setBatch]=useState([]),[value,setValue]=useState('Hello world');
  const dialog=useRef(null);
  qa.settings=settings;qa.saved=saved;qa.batch=batch;qa.value=value;
  return <main><h1>Generation settings</h1><textarea aria-label="Fixture text" value={value} onChange={event=>setValue(event.target.value)}/>
    <ImageSettingsControls settings={settings} model={{id:settings.modelId}} onChange={patch=>setSettings(current=>({...current,...patch}))}/>
    <button onClick={()=>setSaved(imageRequest(settings,'next'))}>Capture fixture request</button>
    <section id="receipt"><GenerationReceipt value={saved}/></section>
    <ImageBatchControls settings={settings} onChange={patch=>setSettings(current=>({...current,...patch}))} onSubmit={items=>{setBatch(items.map((item,index)=>imageRequest(item.settings,String(index))));return true;}}/>
    <section id="batch">{batch.map(value=><GenerationReceipt key={value.request_id} value={value}/>)}</section>
    <section id="video"><GenerationReceipt kind="video" value={{model_id:'wan2.2-i2v-14b-uncensored',width:512,height:512,steps:20,guidance:3.5,frames:17,fps:16,seed:4}}/></section>
    <WorkflowReceipts record={{submitted_settings:[{stage_id:'one',operation:'multi_reference',provider_slot:'local-sdxl-ip-adapter',model_id:'dreamshaper-xl-1-0',width:512,height:512,steps:30,guidance:5.5,seed:42,strength:.3,reference_scale:.6}]}}/>
    <button onClick={()=>dialog.current.showModal()}>Open fixture dialog</button>
    <dialog ref={dialog} className="fixture-dialog"><textarea aria-label="Dialog text" defaultValue="Parent field"/><SettingHint setting="Guidance"/><button onClick={()=>dialog.current.close()}>Close fixture dialog</button></dialog>
    <EmojiPicker/>
  </main>;
}
createRoot(document.getElementById('root')).render(<Fixture/>);
