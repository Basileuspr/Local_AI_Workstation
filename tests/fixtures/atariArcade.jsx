import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import BreakRoom from '../../src/components/BreakRoom';
import {atariTestRom} from './atariTestRom';
import {readArcadeSlot} from '../../src/arcade/state';
import {romHash} from '../../src/arcade/input';
import '../../src/styles.css';
import './atariArcade.css';
const qa=window.arcadeQA={errors:[],messages:[],frames:[],workers:[],pads:[],audioStops:0,audioNodes:0,rom:atariTestRom(),readArcadeSlot,romHash};
window.addEventListener('error',event=>qa.errors.push(event.message));
const NativeWorker=window.Worker;
window.Worker=class extends NativeWorker{
  constructor(...args){super(...args);qa.workers.push(this);this.addEventListener('message',event=>{if(event.data.result?.cpuMs!==undefined){qa.frames.push({time:performance.now(),cpuMs:event.data.result.cpuMs,frames:event.data.result.frames});if(qa.frames.length>600)qa.frames.shift();}});}
  postMessage(message,...args){qa.messages.push({type:message.type,time:performance.now(),input:message.data?.input});if(qa.messages.length>600)qa.messages.shift();return super.postMessage(message,...args);}
};
Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>qa.pads});
const NativeAudioNode=window.AudioWorkletNode;
window.AudioWorkletNode=class extends NativeAudioNode{constructor(...args){super(...args);qa.audioNodes++;const original=this.port.postMessage.bind(this.port);this.port.postMessage=(message,...rest)=>{if(message==='stop')qa.audioStops++;return original(message,...rest);};}};
window.fetch=async()=>Response.json({questions:[],people:[]});
function Fixture(){const [active,setActive]=useState(true);qa.setActive=setActive;return <main><BreakRoom active={active}/></main>;}
createRoot(document.getElementById('root')).render(<Fixture/>);
