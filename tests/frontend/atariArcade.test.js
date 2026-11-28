import {describe,it,expect} from 'vitest';
import {ArcadeMachine} from '../../src/arcade/machine';
import {validateMachineState,validateSave} from '../../src/arcade/state';
import {arcadeInputs,validateRom} from '../../src/arcade/input';
import {atariTestRom} from '../fixtures/atariTestRom';

const hash='a'.repeat(64);
function fixture(){
  const frames=[];
  const screen={lines:216,resize(lines){this.lines=lines;},setTv(){},capture(pixels,lines,top){frames.push({pixels:pixels.slice(),lines,top});}};
  return {machine:new ArcadeMachine(screen,atariTestRom(),hash),frames};
}
const picture=()=>({width:160,height:216,pixels:new Uint8ClampedArray(160*216*4)});
describe('Atari arcade boundary',()=>{
  it('restores exact CPU, RAM, timing and partial-frame pixels after advancing',()=>{
    const {machine,frames}=fixture();for(let i=0;i<4;i++)machine.tick(16.7);
    const saved=machine.save(picture());for(let i=0;i<7;i++)machine.tick(16.7);
    const expected=machine.emulator.machine.saveState(),expectedFrame=frames.at(-1);
    machine.restore(saved);for(let i=0;i<7;i++)machine.tick(16.7);
    expect(machine.emulator.machine.saveState()).toEqual(expected);
    expect(frames.at(-1)).toEqual(expectedFrame);
  });
  it('restores a PAL save to a newly loaded NTSC cartridge',()=>{
    const {machine}=fixture();machine.configure({tv:'pal'});machine.tick(16.7);const saved=machine.save(picture());
    const other=fixture().machine;other.restore(saved);expect(other.emulator.machine.tv).toBe('pal');
  });
  it('does not mutate the current game for a wrong ROM, unknown field, malformed buffer or bad timing',()=>{
    const {machine}=fixture();machine.tick(16.7);const saved=machine.save(picture());
    const variants=[value=>value.romHash='b'.repeat(64),value=>value.machine.state.fields.unexpected=1,value=>value.frame.pixels=new Uint8ClampedArray(2),value=>value.machine.state.fields.tia.fields.hclock=999,value=>value.displayBuffers=[]];
    for(const change of variants){const invalid=structuredClone(saved);change(invalid);const before=machine.emulator.machine.saveState();expect(()=>machine.restore(invalid)).toThrow();expect(machine.emulator.machine.saveState()).toEqual(before);}
  });
  it('blocks prototype keys and non-finite values without creating properties',()=>{
    const pollution=JSON.parse('{"fields":{"__proto__":{"fields":{"polluted":true}}}}');
    expect(()=>validateMachineState(pollution,{fields:{safe:0}})).toThrow();expect({}.polluted).toBeUndefined();
    expect(()=>validateMachineState(NaN,1)).toThrow();expect(()=>validateMachineState(Infinity,0)).toThrow();
  });
  it('combines two players, touch, standard pads and console buttons',()=>{
    const pad={connected:true,axes:[.6,-.8],buttons:Array.from({length:16},(_,index)=>({pressed:[0,9].includes(index)}))};
    const input=arcadeInputs(new Set(['ArrowLeft','KeyF','F1']),[pad],new Set([16]));
    expect(input.players[0]).toEqual({dirs:13,fire:true,analogX:.6});expect(input.players[1].fire).toBe(true);expect(input.reset&&input.select).toBe(true);
    expect(arcadeInputs(new Set(),[{...pad,connected:false}]).players[0]).toEqual({dirs:0,fire:false,analogX:0});
  });
  it('rejects non-cartridge files and never advances a large real-time backlog',()=>{
    expect(()=>validateRom({name:'script.html',size:4096})).toThrow();expect(()=>validateRom({name:'game.bin',size:1})).toThrow();
    expect(()=>validateRom({name:'game.a26',size:4096})).not.toThrow();
    const {machine}=fixture(),before=machine.emulator.machine.cycles;machine.tick(600000);
    expect(machine.emulator.machine.cycles-before).toBeLessThan(42000);
  });
});
