import workletUrl from '../vendor/atari2600/src/audio/tia-worklet.ts?worker&url';
import {audioOutput} from '../audioOutput';
const installed=new WeakMap();
export async function openArcadeAudio(){
  const {context,input}=await audioOutput.mixer.liveInput('audio');
  if(!installed.has(context))installed.set(context,context.audioWorklet.addModule(workletUrl).catch(error=>{installed.delete(context);throw error;}));
  await installed.get(context);
  const node=new AudioWorkletNode(context,'tia-player',{outputChannelCount:[2]}),gain=context.createGain();
  gain.gain.value=.35;node.connect(gain);gain.connect(input);
  let closed=false;
  return {sampleRate:context.sampleRate,play(samples){if(!closed&&samples.length)node.port.postMessage(samples,[samples.buffer]);},
    close(){if(closed)return;closed=true;gain.gain.value=0;node.port.postMessage('stop');node.disconnect();gain.disconnect();node.port.close();}};
}
