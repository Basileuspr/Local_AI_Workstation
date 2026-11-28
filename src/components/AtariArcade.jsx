import {useEffect,useRef,useState} from 'react';
import FreshFileInput from './FreshFileInput';
import {createArcadeController} from '../arcade/controller';
import {KEY_INPUT} from '../arcade/input';
import {readArcadeSlot,writeArcadeSlot,deleteArcadeSlot} from '../arcade/state';
import coreLicense from '../vendor/atari2600/LICENSE?raw';
import './AtariArcade.css';

const defaultConsole={tv:'auto',controllers:['joystick','joystick'],switches:{color:true,leftDifficultyA:false,rightDifficultyA:false}};
const schemes=['auto','2K','4K','CV','F8','F8SC','F6','F6SC','F4','F4SC','EF','EFSC','FE','E0','E7','3F','3E','FA','UA','0840'];
export default function AtariArcade({active=true}){
  const canvas=useRef(null),controller=useRef(null),panel=useRef(null),mounted=useRef(false),activeRef=useRef(active),operationPending=useRef(false);
  const [state,setState]=useState({loaded:false,playing:false,status:'Choose a local cartridge to begin.'});
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sound,setSound]=useState(false),[scheme,setScheme]=useState('auto'),[settings,setSettings]=useState(defaultConsole),[slot,setSlot]=useState(1),[slots,setSlots]=useState({});
  activeRef.current=active;
  useEffect(()=>{
    mounted.current=true;const current=createArcadeController(canvas.current,value=>{if(mounted.current)setState(value);});controller.current=current;
    const pause=()=>current.pause('Paused because the arcade lost focus. Press Play to continue.');
    const visibility=()=>{if(document.hidden)pause();};
    window.addEventListener('blur',pause);document.addEventListener('visibilitychange',visibility);
    return()=>{mounted.current=false;window.removeEventListener('blur',pause);document.removeEventListener('visibilitychange',visibility);current.dispose();controller.current=null;};
  },[]);
  useEffect(()=>{if(!active)controller.current?.pause('Paused while the arcade is closed. Press Play to continue.');},[active]);
  async function refreshSlots(hash){const values=await Promise.all([1,2,3].map(async number=>[number,await readArcadeSlot(hash,number)]));if(mounted.current)setSlots(Object.fromEntries(values));}
  async function action(operation){if(operationPending.current)return;operationPending.current=true;setBusy(true);setError('');try{await operation();}catch(e){if(mounted.current)setError(e.message);}finally{operationPending.current=false;if(mounted.current)setBusy(false);}}
  async function load(selected){if(!selected)return;await controller.current.load(selected,scheme);if(!mounted.current)return;setSettings(defaultConsole);await refreshSlots(controller.current.getSnapshot().hash);}
  async function play(){if(!activeRef.current||document.hidden)return;canvas.current.focus();await controller.current.play(sound);}
  function keyboard(event,down){
    if(event.altKey||event.ctrlKey||event.metaKey)return;
    if(event.code==='Escape'&&down){event.preventDefault();controller.current.pause();return;}
    if(!state.playing||(!KEY_INPUT[event.code]&&!['F1','F2'].includes(event.code)))return;
    event.preventDefault();controller.current.key(event.code,down);
  }
  async function configure(patch){const next={...settings,...patch};await controller.current.configure(next);setSettings(next);}
  const saved=slots[slot];
  return <section className="atari-arcade" ref={panel} aria-label="Atari 2600 arcade" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))controller.current?.pause('Paused because the arcade lost focus. Press Play to continue.');}}>
    <div className="atari-heading"><div><h2>Atari 2600</h2><p>Open a cartridge from your files. Games run locally and pause when you leave.</p></div><span className="atari-badge">LOCAL ARCADE</span></div>
    <div className="atari-load"><label>Cartridge<FreshFileInput aria-label="Atari cartridge" accept=".a26,.bin,.rom" disabled={busy} onChange={event=>{const selected=event.target.files?.[0];event.target.value='';void action(()=>load(selected));}}/></label><label>Cartridge format<select aria-label="Atari cartridge format" value={scheme} disabled={busy||state.loaded} onChange={event=>setScheme(event.target.value)}>{schemes.map(value=><option key={value} value={value}>{value==='auto'?'Detect automatically':value}</option>)}</select></label></div>
    <div className="atari-screen-wrap"><canvas ref={canvas} width="160" height="216" tabIndex="0" aria-label="Atari game screen" onBlur={()=>controller.current?.releaseKeys()} onKeyDown={event=>keyboard(event,true)} onKeyUp={event=>keyboard(event,false)}/>{!state.loaded&&<p>Choose a .a26, .bin or .rom file<br/><small>No game files are bundled.</small></p>}</div>
    <div className="atari-now"><strong>{state.name||'No cartridge loaded'}</strong><span>{state.loaded?`${state.scheme} · ${(state.tv||'ntsc').toUpperCase()}`:'Offline emulation'}</span></div>
    <div className="atari-actions"><button disabled={!state.loaded||busy||!active} onClick={()=>{if(state.playing)controller.current.pause();else void action(play);}}>{state.playing?'Pause':'Play'}</button><button disabled={!state.playing||busy} onClick={()=>controller.current.pulse('F2')}>Game Reset</button><button disabled={!state.playing||busy} onClick={()=>controller.current.pulse('F1')}>Game Select</button><button disabled={!state.loaded||busy} onClick={()=>action(()=>controller.current.reset())}>Power cycle</button><button disabled={!state.loaded||busy} onClick={()=>{controller.current.unload();setSlots({});}}>Close cartridge</button></div>
    <div className="atari-touch" aria-label="Player one touch controls">{[['↑',1],['←',4],['↓',2],['→',8],['Fire',16]].map(([label,bit])=><button key={bit} disabled={!state.playing} aria-label={`Atari ${label==='Fire'?'Fire':({1:'up',2:'down',4:'left',8:'right'})[bit]}`} onPointerDown={event=>{event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);controller.current.touch(bit,true);}} onPointerUp={()=>controller.current.touch(bit,false)} onPointerCancel={()=>controller.current.touch(bit,false)} onLostPointerCapture={()=>controller.current.touch(bit,false)} onKeyDown={event=>{if([' ','Enter'].includes(event.key)){event.preventDefault();controller.current.touch(bit,true);}}} onKeyUp={()=>controller.current.touch(bit,false)} onBlur={()=>controller.current.touch(bit,false)}>{label}</button>)}</div>
    <div className="atari-save"><label>Save slot<select aria-label="Atari save slot" value={slot} onChange={event=>setSlot(Number(event.target.value))}>{[1,2,3].map(number=><option key={number} value={number}>Slot {number}{slots[number]?' · saved':' · empty'}</option>)}</select></label><button disabled={!state.loaded||busy} onClick={()=>action(async()=>{const record=await controller.current.save();await writeArcadeSlot(state.hash,slot,record);await refreshSlots(state.hash);})}>{saved?'Replace saved state':'Save state'}</button><button disabled={!saved||!state.loaded||busy} onClick={()=>action(async()=>{const record=await readArcadeSlot(state.hash,slot);if(!record)throw Error('This save slot is empty.');await controller.current.restore(record);setSettings({tv:record.tvSetting,controllers:record.controllers,switches:record.switches});})}>Load state</button><button disabled={!saved||busy} onClick={()=>action(async()=>{await deleteArcadeSlot(state.hash,slot);await refreshSlots(state.hash);})}>Clear slot</button>{saved&&<small>Saved {new Date(saved.savedAt).toLocaleString()}</small>}</div>
    <p role="status" className="atari-status">{state.status}</p>{(error||state.error)&&<p role="alert" className="atari-error">{error||state.error}</p>}
    <details><summary>Controls and console settings</summary><p>Player 1: arrow keys + Space. Player 2: W A S D + F. Click the screen for keyboard control. Escape pauses. F1 selects; F2 resets. Two connected gamepads use the D-pad or left stick and face buttons; Start resets and Back selects.</p>
      <div className="atari-options"><label><input type="checkbox" checked={sound} onChange={event=>{setSound(event.target.checked);controller.current.pause('Sound preference changed. Press Play to continue.');}}/>Game sound</label><small>Uses the app’s Audio mixer channel and selected output.</small><label>TV standard<select aria-label="Atari TV standard" disabled={!state.loaded||busy} value={settings.tv} onChange={event=>action(()=>configure({tv:event.target.value}))}>{['auto','ntsc','pal','secam'].map(value=><option key={value}>{value}</option>)}</select></label>
        {[0,1].map(index=><label key={index}>Port {index+1}<select aria-label={`Atari controller ${index+1}`} disabled={!state.loaded||busy} value={settings.controllers[index]} onChange={event=>action(()=>configure({controllers:settings.controllers.map((type,i)=>i===index?event.target.value:type)}))}><option value="joystick">Joystick</option><option value="paddles" disabled={index===1}>Paddles</option></select></label>)}
        {settings.controllers[0]==='paddles'&&<small>The first two players control the left port’s paddle pair. Move left/right to turn, Fire to press.</small>}
        {['color','leftDifficultyA','rightDifficultyA'].map(key=><label key={key}><input type="checkbox" checked={settings.switches[key]} disabled={!state.loaded||busy} onChange={event=>action(()=>configure({switches:{...settings.switches,[key]:event.target.checked}}))}/>{{color:'Color TV',leftDifficultyA:'Left difficulty A',rightDifficultyA:'Right difficulty A'}[key]}</label>)}
      </div><p>Saved states stay in this app’s local browser storage. Reopen the same cartridge to load them. Cartridge files stay unchanged. Closing, changing workspaces or losing window focus pauses play; resume is always manual.</p>
      <small>Core: <a href="https://github.com/mohrt/atari2600" target="_blank" rel="noreferrer">Monte Ohrt’s Atari 2600 emulator</a>, MIT. Common cartridge formats are supported; compatibility with every game is not guaranteed. {state.playing&&`${state.gamepads||0} gamepads · last worker frame ${state.cpuMs||0} ms`}</small>
      <details className="atari-license"><summary>Emulator license</summary><pre>{coreLicense}</pre></details>
    </details>
  </section>;
}
