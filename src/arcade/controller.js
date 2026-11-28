import {arcadeInputs,romHash,validateRom} from './input';
import {openArcadeAudio} from './audio';

export function createArcadeController(canvas,onChange,environment={}){
  const env={raf:callback=>requestAnimationFrame(callback),cancel:id=>cancelAnimationFrame(id),gamepads:()=>navigator.getGamepads?.()||[],
    worker:()=>new Worker(new URL('./worker.js',import.meta.url),{type:'module'}),audio:openArcadeAudio,...environment};
  let worker=null,id=0,disposed=false,animation=null,last=0,pendingFrame=false,version=0,loadVersion=0,audio=null,ticks=0;
  let state={loaded:false,playing:false,name:'',hash:'',scheme:'',tv:'ntsc',status:'Choose a local cartridge to begin.',error:'',cpuMs:0,gamepads:0,frames:0};
  const requests=new Map(),keys=new Set(),touch=new Set();
  const publish=patch=>{state={...state,...patch};if(!disposed)onChange({...state});};
  function fail(error){pause('Paused after an emulator error.');publish({error:error.message});}
  function terminate(){worker?.terminate();worker=null;for(const request of requests.values()){clearTimeout(request.timer);request.reject(Error('The emulator was closed.'));}requests.clear();}
  function call(type,data){
    if(disposed)return Promise.reject(Error('The arcade is closed.'));
    if(!worker){
      worker=env.worker();
      worker.onmessage=event=>{const request=requests.get(event.data.id);if(!request)return;clearTimeout(request.timer);requests.delete(event.data.id);event.data.error?request.reject(Error(event.data.error)):request.resolve(event.data.result);};
      worker.onerror=()=>{terminate();publish({loaded:false});fail(Error('The emulator stopped. Reopen the cartridge to try again.'));};
    }
    return new Promise((resolve,reject)=>{
      const key=++id;
      const timer=setTimeout(()=>{requests.delete(key);reject(Error('The emulator did not respond. Reopen the cartridge to try again.'));terminate();pause('Paused after a timeout.');publish({loaded:false});},5000);
      requests.set(key,{resolve,reject,timer});worker.postMessage({id:key,type,data});
    });
  }
  function draw(frame){
    if(!frame?.pixels)return;
    if(canvas.width!==frame.width)canvas.width=frame.width;if(canvas.height!==frame.height)canvas.height=frame.height;
    canvas.getContext('2d').putImageData(new ImageData(frame.pixels,frame.width,frame.height),0,0);
  }
  function closeAudio(){audio?.close();audio=null;}
  function pause(status='Paused. Press Play to continue.'){
    version++;if(animation!==null)env.cancel(animation);animation=null;last=0;keys.clear();touch.clear();closeAudio();
    const wasPlaying=state.playing;publish({playing:false,status});
    if(wasPlaying&&worker)void call('pause').catch(()=>{});
  }
  async function frame(now){
    animation=null;if(disposed||!state.playing)return;
    if(!pendingFrame){
      const activeVersion=version,input=arcadeInputs(keys,env.gamepads(),touch),elapsed=last?Math.max(0,Math.min(34,now-last)):1000/60;last=now;pendingFrame=true;
      try{
        const result=await call('tick',{elapsed,input,sampleRate:audio?.sampleRate||48000});
        if(disposed||version!==activeVersion)return;
        draw(result);audio?.play(result.samples);ticks++;
        if(ticks%30===0)publish({cpuMs:Math.round(result.cpuMs*10)/10,frames:result.frames,tv:result.tv,gamepads:input.gamepads});
      }catch(error){if(!disposed&&state.playing)fail(error);}
      finally{pendingFrame=false;}
    }
    if(!disposed&&state.playing)animation=env.raf(frame);
  }
  return {
    getSnapshot:()=>({...state}),
    async load(file,scheme='auto'){
      validateRom(file);pause('Loading cartridge…');const activeVersion=++loadVersion;
      const bytes=await file.arrayBuffer(),hash=await romHash(bytes);
      if(disposed||loadVersion!==activeVersion)return;
      const result=await call('load',{rom:bytes,hash,scheme});
      if(disposed||loadVersion!==activeVersion)return;
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
      publish({loaded:true,playing:false,name:file.name,hash,scheme:result.scheme,tv:result.tv,frames:0,error:'',status:'Cartridge ready. Press Play.'});
    },
    async play(sound=false){
      if(disposed||!state.loaded||state.playing)return;
      const activeVersion=++version;publish({error:''});
      if(sound)try{const opened=await env.audio();if(disposed||version!==activeVersion){opened.close();return;}audio=opened;}catch{publish({error:'Game sound could not start. Playback will continue silently.'});}
      if(disposed||version!==activeVersion)return;
      last=0;publish({playing:true,status:'Playing'});animation=env.raf(frame);
    },
    pause,
    key(code,down){if(down)keys.add(code);else keys.delete(code);},
    releaseKeys(){keys.clear();},
    touch(bit,down){if(down)touch.add(bit);else touch.delete(bit);},
    pulse(code){keys.add(code);setTimeout(()=>keys.delete(code),150);},
    async configure(settings){pause();await call('configure',settings);},
    async reset(){pause();await call('reset');publish({status:'Console restarted. Press Play.'});},
    async save(){pause('Saving…');const record=await call('save');publish({status:'Paused. Save state captured.'});return record;},
    async restore(record){pause('Loading saved state…');const result=await call('restore',record);draw(result);publish({tv:result.tv,status:'Saved state restored. Press Play.',error:''});return record;},
    unload(){loadVersion++;pause();terminate();publish({loaded:false,name:'',hash:'',scheme:'',frames:0,error:'',status:'Cartridge closed.'});canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);},
    dispose(){loadVersion++;pause();disposed=true;terminate();},
  };
}
