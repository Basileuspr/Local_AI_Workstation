export const ARCADE_CORE='9374aef2bc4bbed097b1cc884645f1a879f8d1ac';
export const ARCADE_SCHEMA=1;
const forbidden=new Set(['__proto__','prototype','constructor']);

// IndexedDB is local, but stale/corrupt records must never write arbitrary fields
// into the emulator's object graph. No external snapshot parser is exposed.
export function validateMachineState(value, template, depth=0, budget={left:100000}) {
  if(depth>40||--budget.left<0)throw Error('The saved state is too complex.');
  if(template===null||template===undefined){if(value!==template)throw Error('The saved state has an incompatible value.');return;}
  if(typeof template==='number'){
    if(typeof value!=='number'||(Number.isFinite(template)?!Number.isFinite(value)||Math.abs(value)>1e12:value!==template))throw Error('The saved state has an invalid number.');
    return;
  }
  if(typeof template!=='object'){
    if(typeof value!==typeof template||(typeof template==='string'&&value!==template))throw Error('The saved state has an incompatible value.');
    return;
  }
  if(ArrayBuffer.isView(template)){
    if(!ArrayBuffer.isView(value)||value.constructor!==template.constructor||value.length!==template.length)throw Error('The saved state has an incompatible buffer.');
    for(let i=0;i<value.length;i++)validateMachineState(value[i],template[i],depth+1,budget);
    return;
  }
  if(!value||typeof value!=='object'||Array.isArray(value)!==Array.isArray(template))throw Error('The saved state has an incompatible shape.');
  const expected=Object.keys(template), keys=Object.keys(value);
  if(keys.length!==expected.length||keys.some(key=>forbidden.has(key)||!Object.hasOwn(template,key)))throw Error('The saved state has unknown fields.');
  for(const key of expected)validateMachineState(value[key],template[key],depth+1,budget);
}

export function validateSave(record, romHash, scheme, template) {
  if(!record||record.schema!==ARCADE_SCHEMA||record.core!==ARCADE_CORE||record.romHash!==romHash||record.scheme!==scheme)throw Error('This saved state belongs to a different cartridge or emulator version.');
  if(!['auto','ntsc','pal','secam'].includes(record.tvSetting)||!['ntsc','pal','secam'].includes(record.machine?.tv))throw Error('The saved TV standard is invalid.');
  // tv is validated above and may legitimately differ from a fresh NTSC console.
  validateMachineState(record.machine.state,{...template.state,fields:{...template.state.fields,tv:record.machine.tv}});
  const fields=record.machine.state.fields, cpu=fields.cpu.fields, tia=fields.tia.fields, audio=tia.audio.fields;
  const integer=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
  if(!integer(fields.cycles,0,1e12)||!integer(tia.hclock,0,227)||!integer(tia.line,0,400)||!integer(tia.pendingCount,0,16)||!integer(tia.framebufferIndex,0,1)||!integer(cpu.pc,0,65535)||['a','x','y','sp'].some(key=>!integer(cpu[key],0,255))||audio.inputRate<1||audio.inputRate>1e6||audio.outputRate<8000||audio.outputRate>192000||audio.phase<0||audio.phase>=audio.inputRate||audio.length!==0)throw Error('The saved machine timing is invalid.');
  if(!Array.isArray(record.displayBuffers)||record.displayBuffers.length!==2||record.displayBuffers.some(buffer=>!(buffer instanceof Uint8Array)||buffer.length!==160*400))throw Error('The saved video buffers are invalid.');
  if(!record.switches||['color','leftDifficultyA','rightDifficultyA'].some(key=>typeof record.switches[key]!=='boolean'))throw Error('The saved console switches are invalid.');
  if(!Array.isArray(record.controllers)||record.controllers.length!==2||record.controllers.some(value=>!['joystick','paddles'].includes(value)))throw Error('The saved controllers are invalid.');
  const frame=record.frame;
  if(!frame||frame.width!==160||![216,256].includes(frame.height)||!(frame.pixels instanceof Uint8ClampedArray)||frame.pixels.length!==frame.width*frame.height*4)throw Error('The saved picture is invalid.');
}

async function withStore(mode, operation) {
  const db=await new Promise((resolve,reject)=>{
    const open=indexedDB.open('law-atari-save-slots-v1',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('slots');
    open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(Error('Saved games could not be opened.'));
  });
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('slots',mode);let value;
    const request=operation(tx.objectStore('slots'));
    request.onsuccess=()=>{value=request.result;};
    tx.oncomplete=()=>resolve(value);tx.onabort=tx.onerror=()=>reject(Error('The saved game could not be stored or read. Your loaded cartridge is unchanged.'));
  });}finally{db.close();}
}
const slotKey=(hash,slot)=>{if(!/^[a-f0-9]{64}$/.test(hash)||![1,2,3].includes(slot))throw Error('Choose a valid save slot.');return `${hash}:${slot}`;};
export const readArcadeSlot=(hash,slot)=>withStore('readonly',store=>store.get(slotKey(hash,slot)));
export const writeArcadeSlot=(hash,slot,record)=>withStore('readwrite',store=>store.put(record,slotKey(hash,slot)));
export const deleteArcadeSlot=(hash,slot)=>withStore('readwrite',store=>store.delete(slotKey(hash,slot)));
