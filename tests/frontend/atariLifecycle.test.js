import {afterEach,describe,expect,it,vi} from 'vitest';
vi.mock('../../src/arcade/audio',()=>({openArcadeAudio:vi.fn()}));
import {createArcadeController} from '../../src/arcade/controller';

const controllers=[];
afterEach(()=>{controllers.splice(0).forEach(controller=>controller.dispose());});
function fixture(audio=async()=>({close:vi.fn(),play:vi.fn(),sampleRate:48000})){
  const requests=[],frames=new Map();let frameId=0;
  const worker={postMessage:request=>requests.push(request),terminate:vi.fn()};
  const canvas={width:160,height:216,getContext:()=>({clearRect:vi.fn()})};
  const controller=createArcadeController(canvas,()=>{}, {
    worker:()=>worker,audio,gamepads:()=>[],
    raf:callback=>{frames.set(++frameId,callback);return frameId;},cancel:id=>frames.delete(id),
  });
  controllers.push(controller);
  const reply=(request,result)=>worker.onmessage({data:{id:request.id,result}});
  const nextFrame=()=>{const [id,callback]=frames.entries().next().value;frames.delete(id);return callback(100);};
  async function beginLoad(){
    const promise=controller.load({name:'signal.a26',size:4096,arrayBuffer:async()=>new ArrayBuffer(4096)});
    await vi.waitFor(()=>expect(requests.at(-1)?.type).toBe('load'));
    return {promise,complete:()=>reply(requests.at(-1),{scheme:'4K',tv:'ntsc'})};
  }
  async function load(){const pending=await beginLoad();pending.complete();await pending.promise;}
  return {controller,worker,requests,frames,reply,nextFrame,beginLoad,load};
}

describe('Atari controller lifecycle',()=>{
  it('retains the loaded cartridge when focus is lost while the worker is loading',async()=>{
    const test=fixture(),pending=await test.beginLoad();
    test.controller.pause();pending.complete();await pending.promise;
    expect(test.controller.getSnapshot()).toMatchObject({loaded:true,playing:false,name:'signal.a26'});
    expect(test.frames.size).toBe(0);
  });
  it('closes late audio initialization and never resumes after a pause',async()=>{
    let resolveAudio;const close=vi.fn(),test=fixture(()=>new Promise(resolve=>{resolveAudio=resolve;}));
    await test.load();const playing=test.controller.play(true);test.controller.pause();
    resolveAudio({close,play:vi.fn(),sampleRate:48000});await playing;
    expect(close).toHaveBeenCalledOnce();expect(test.frames.size).toBe(0);
    expect(test.controller.getSnapshot().playing).toBe(false);
  });
  it('discards an in-flight frame after pause and terminates outstanding calls on close',async()=>{
    const play=vi.fn(),test=fixture(async()=>({close:vi.fn(),play,sampleRate:48000}));
    await test.load();await test.controller.play(true);
    const pending=test.nextFrame(),request=test.requests.at(-1);expect(request.type).toBe('tick');
    test.controller.pause();test.reply(request,{samples:new Float32Array(4)});await pending;
    expect(play).not.toHaveBeenCalled();expect(test.frames.size).toBe(0);
    test.controller.unload();expect(test.worker.terminate).toHaveBeenCalledOnce();
    expect(test.controller.getSnapshot().loaded).toBe(false);
  });
});
