import {arcadeInputs,romHash,validateRom} from './input';
import {openArcadeAudio} from './audio';

export function createArcadeController(canvas,onChange,environment={}){
  // UI lifecycle owner: only this controller schedules frames. worker.js handles
  // one bounded request at a time; state.js/machine.js validate saved snapshots.
  const env={raf:callback=>requestAnimationFrame(callback),cancel:id=>cancelAnimationFrame(id),gamepads:()=>navigator.getGamepads?.()||[],
    worker:()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),audio:openArcadeAudio,...environment};
  let worker=null,id=0,disposed=false,animation=null,previousFrameTime=0,framePending=false,playbackEpoch=0,cartridgeLoadEpoch=0,audio=null,completedTicks=0;
  // A pause invalidates pending frame/audio results, but not a cartridge load.
  // Unload/dispose invalidate both. Separate epochs prevent blur during loading
  // from leaving the displayed cartridge hash out of step with the worker.
  let state={loaded:false,playing:false,name:'',hash:'',scheme:'',tv:'ntsc',status:'Choose a local cartridge to begin.',error:'',cpuMs:0,gamepads:0,frames:0};
  const requests=new Map(),keys=new Set(),touch=new Set();
  const updateStatus=patch=>{state={...state,...patch};if(!disposed)onChange({...state});};
  function pauseAfterError(error){pause('Paused after an emulator error.');updateStatus({error:error.message});}
  function terminateWorker(){worker?.terminate();worker=null;for(const request of requests.values()){clearTimeout(request.timer);request.reject(Error('The emulator was closed.'));}requests.clear();}
  function requestWorker(type,data){
    // Correlate replies and bound hangs. The worker never chooses a URL or owns
    // a recurring timer; a timeout ends its lifetime and rejects waiting calls.
    if(disposed)return Promise.reject(Error('The arcade is closed.'));
    if(!worker){
      worker=env.worker();
      worker.onmessage=event=>{const request=requests.get(event.data.id);if(!request)return;clearTimeout(request.timer);requests.delete(event.data.id);event.data.error?request.reject(Error(event.data.error)):request.resolve(event.data.result);};
      worker.onerror=()=>{terminateWorker();updateStatus({loaded:false});pauseAfterError(Error('The emulator stopped. Reopen the cartridge to try again.'));};
    }
    return new Promise((resolve,reject)=>{
      const key=++id;
      const timer=setTimeout(()=>{requests.delete(key);reject(Error('The emulator did not respond. Reopen the cartridge to try again.'));terminateWorker();pause('Paused after a timeout.');updateStatus({loaded:false});},5000);
      requests.set(key,{resolve,reject,timer});worker.postMessage({id:key,type,data});
    });
  }
  function drawFrame(frame){
    if(!frame?.pixels)return;
    if(canvas.width!==frame.width)canvas.width=frame.width;if(canvas.height!==frame.height)canvas.height=frame.height;
    canvas.getContext('2d').putImageData(new ImageData(frame.pixels,frame.width,frame.height),0,0);
  }
  function closeAudio(){audio?.close();audio=null;}
  function pause(status='Paused. Press Play to continue.'){
    playbackEpoch++;if(animation!==null)env.cancel(animation);animation=null;previousFrameTime=0;keys.clear();touch.clear();closeAudio();
    const wasPlaying=state.playing;updateStatus({playing:false,status});
    if(wasPlaying&&worker)void requestWorker('pause').catch(()=>{});
  }
  async function advancePlaybackFrame(now){
    // One in-flight tick prevents a slow machine from accumulating a backlog.
    animation=null;if(disposed||!state.playing)return;
    if(!framePending){
      const activeVersion=playbackEpoch,input=arcadeInputs(keys,env.gamepads(),touch),elapsed=previousFrameTime?Math.max(0,Math.min(34,now-previousFrameTime)):1000/60;previousFrameTime=now;framePending=true;
      try{
        const result=await requestWorker('tick',{elapsed,input,sampleRate:audio?.sampleRate||48000});
        if(disposed||playbackEpoch!==activeVersion)return;
        drawFrame(result);audio?.play(result.samples);completedTicks++;
        if(completedTicks%30===0)updateStatus({cpuMs:Math.round(result.cpuMs*10)/10,frames:result.frames,tv:result.tv,gamepads:input.gamepads});
      }catch(error){if(!disposed&&state.playing)pauseAfterError(error);}
      finally{framePending=false;}
    }
    if(!disposed&&state.playing)animation=env.raf(advancePlaybackFrame);
  }
  return {
    getSnapshot:()=>({...state}),
    async load(file,scheme='auto'){
      validateRom(file);pause('Loading cartridge…');const activeVersion=++cartridgeLoadEpoch;
      const bytes=await file.arrayBuffer(),hash=await romHash(bytes);
      if(disposed||cartridgeLoadEpoch!==activeVersion)return;
      const result=await requestWorker('load',{rom:bytes,hash,scheme});
      if(disposed||cartridgeLoadEpoch!==activeVersion)return;
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
      updateStatus({loaded:true,playing:false,name:file.name,hash,scheme:result.scheme,tv:result.tv,frames:0,error:'',status:'Cartridge ready. Press Play.'});
    },
    async play(sound=false){
      if(disposed||!state.loaded||state.playing)return;
      const activeVersion=++playbackEpoch;updateStatus({error:''});
      if(sound)try{const opened=await env.audio();if(disposed||playbackEpoch!==activeVersion){opened.close();return;}audio=opened;}catch{updateStatus({error:'Game sound could not start. Playback will continue silently.'});}
      if(disposed||playbackEpoch!==activeVersion)return;
      previousFrameTime=0;updateStatus({playing:true,status:'Playing'});animation=env.raf(advancePlaybackFrame);
    },
    pause,
    key(code,down){if(down)keys.add(code);else keys.delete(code);},
    releaseKeys(){keys.clear();},
    touch(bit,down){if(down)touch.add(bit);else touch.delete(bit);},
    pulse(code){keys.add(code);setTimeout(()=>keys.delete(code),150);},
    async configure(settings){pause();await requestWorker('configure',settings);},
    async reset(){pause();await requestWorker('reset');updateStatus({status:'Console restarted. Press Play.'});},
    async save(){pause('Saving…');const record=await requestWorker('save');updateStatus({status:'Paused. Save state captured.'});return record;},
    async restore(record){pause('Loading saved state…');const result=await requestWorker('restore',record);drawFrame(result);updateStatus({tv:result.tv,status:'Saved state restored. Press Play.',error:''});return record;},
    unload(){cartridgeLoadEpoch++;pause();terminateWorker();updateStatus({loaded:false,name:'',hash:'',scheme:'',frames:0,error:'',status:'Cartridge closed.'});canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);},
    dispose(){cartridgeLoadEpoch++;pause();disposed=true;terminateWorker();},
  };
}
