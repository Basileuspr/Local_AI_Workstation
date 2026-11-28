import {ArcadeMachine} from './machine';
import {Screen} from '../vendor/atari2600/src/render/screen';
// Message-driven execution only. controller.js owns scheduling and termination;
// ArcadeMachine owns console state, and no ROM bytes are written to storage here.
let machine,canvas,screen;
const picture=()=>{const value=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);return {width:value.width,height:value.height,pixels:value.data};};
self.onmessage=event=>{
  const {id,type,data}=event.data;
  try{
    let result;
    if(type==='load'){
      const nextCanvas=new OffscreenCanvas(160,216),nextScreen=new Screen(nextCanvas,216);
      const next=new ArcadeMachine(nextScreen,new Uint8Array(data.rom),data.hash,data.scheme);
      machine=next;canvas=nextCanvas;screen=nextScreen;
      result={scheme:machine.scheme,tv:machine.emulator.machine.tv};
    }else{
      if(!machine)throw Error('Load a cartridge first.');
      if(type==='tick'){
        const start=performance.now(),samples=machine.tick(data.elapsed,data.input,data.sampleRate);screen.present();
        result={...picture(),samples,cpuMs:performance.now()-start,frames:machine.emulator.machine.tia.frameCount,tv:machine.emulator.machine.tv};
        self.postMessage({id,result},[result.pixels.buffer,samples.buffer]);return;
      }else if(type==='pause'){machine.clearInput();result=true;}
      else if(type==='configure'){machine.configure(data);result=true;}
      else if(type==='save'){machine.clearInput();result=machine.save(picture());}
      else if(type==='restore'){
        machine.restore(data);canvas.getContext('2d').putImageData(new ImageData(data.frame.pixels,data.frame.width,data.frame.height),0,0);
        result={...picture(),tv:machine.emulator.machine.tv,controllers:machine.controllers};
      }else if(type==='reset'){machine.emulator.machine.reset();machine.clearInput();result=true;}
      else throw Error('Unknown arcade action.');
    }
    self.postMessage({id,result});
  }catch(error){self.postMessage({id,error:error.message||'The cartridge could not be emulated.'});}
};
