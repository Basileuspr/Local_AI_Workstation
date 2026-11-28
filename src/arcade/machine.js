import {Emulator} from '../vendor/atari2600/src/emulator';
import {createCartridge} from '../vendor/atari2600/src/cart/detect';
import {SCHEMES} from '../vendor/atari2600/src/cart/cartridge';
import {ControllerPorts} from '../vendor/atari2600/src/io/controllers/ports';
import {ARCADE_CORE,ARCADE_SCHEMA,validateSave} from './state';

export class ArcadeMachine {
  constructor(screen, image, hash, scheme='auto'){
    if(!(image instanceof Uint8Array)||image.length<128||image.length>0x80000||image.length%128)throw Error('Unsupported cartridge size.');
    if(scheme!=='auto'&&!SCHEMES.includes(scheme))throw Error('Unknown cartridge format.');
    this.emulator=new Emulator(screen);this.ports=new ControllerPorts(this.emulator.machine);
    this.emulator.insertCartridge(createCartridge(image,scheme==='auto'?undefined:scheme));
    this.hash=hash;this.scheme=this.emulator.machine.cartridge.scheme;
    this.controllers=['joystick','joystick'];this.clearInput();
  }
  configure({tv='auto',controllers=['joystick','joystick'],switches={}}={}){
    if(!['auto','ntsc','pal','secam'].includes(tv)||controllers.length!==2||controllers.some(type=>!['joystick','paddles'].includes(type)))throw Error('Unsupported console settings.');
    if(this.emulator.tvSetting!==tv)this.emulator.setTvSetting(tv);
    this.controllers=[...controllers];controllers.forEach((type,index)=>this.ports.setType(index,type));
    for(const key of ['color','leftDifficultyA','rightDifficultyA'])if(typeof switches[key]==='boolean')this.ports.switches[key]=switches[key];
  }
  clearInput(){
    this.ports.players.forEach(player=>player.clear('workstation'));
    this.ports.switches.buttons.set('workstation',false,false);this.ports.update(0);
    this.emulator.resetTiming();this.emulator.takeAudioSamples();
  }
  tick(elapsed,input={},sampleRate=48000){
    if(!Number.isFinite(elapsed)||elapsed<0)throw Error('Invalid frame interval.');
    if(![22050,24000,44100,48000,88200,96000,176400,192000].includes(sampleRate))throw Error('Unsupported audio rate.');
    this.emulator.setAudioRate(sampleRate);
    this.ports.players.slice(0,2).forEach((player,index)=>{
      const state=input.players?.[index]||{};
      player.set('workstation',{dirs:(Number(state.dirs)||0)&15,fire:state.fire===true,analogX:Math.max(-1,Math.min(1,Number(state.analogX)||0))});
    });
    this.ports.switches.buttons.set('workstation',input.reset===true,input.select===true);
    const interval=Math.min(elapsed,34);this.ports.update(interval);this.emulator.run(interval);
    return this.emulator.takeAudioSamples();
  }
  save(frame){
    this.clearInput();
    const switches=this.ports.switches;
    return {schema:ARCADE_SCHEMA,core:ARCADE_CORE,romHash:this.hash,scheme:this.scheme,savedAt:new Date().toISOString(),
      tvSetting:this.emulator.tvSetting,controllers:[...this.controllers],switches:{color:switches.color,leftDifficultyA:switches.leftDifficultyA,rightDifficultyA:switches.rightDifficultyA},
      machine:this.emulator.machine.saveState(),displayBuffers:this.emulator.machine.tia.framebuffers.map(buffer=>buffer.slice()),frame};
  }
  restore(record){
    validateSave(record,this.hash,this.scheme,this.emulator.machine.saveState());
    this.emulator.machine.loadState(record.machine);
    // The generic upstream snapshot intentionally omits render buffers. Keep the
    // unfinished frame and reconnect the derived pointer after restoring its index.
    const tia=this.emulator.machine.tia;
    record.displayBuffers.forEach((buffer,index)=>tia.framebuffers[index].set(buffer));
    tia.framebuffer=tia.framebuffers[tia.framebufferIndex];
    this.configure({tv:record.tvSetting,controllers:record.controllers,switches:record.switches});
    this.emulator.restoredTv(record.machine.tv);this.clearInput();
  }
}
