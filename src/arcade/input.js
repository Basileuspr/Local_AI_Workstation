export const KEY_INPUT={ArrowUp:[0,1],ArrowDown:[0,2],ArrowLeft:[0,4],ArrowRight:[0,8],Space:[0,16],KeyW:[1,1],KeyS:[1,2],KeyA:[1,4],KeyD:[1,8],KeyF:[1,16]};
const pressed=(pad,index)=>!!pad?.buttons?.[index]?.pressed;
export function arcadeInputs(keys=new Set(), pads=[], touch=new Set()) {
  const players=[{dirs:0,fire:false,analogX:0},{dirs:0,fire:false,analogX:0}];
  for(const code of keys){const mapping=KEY_INPUT[code];if(mapping){const [player,bit]=mapping;if(bit===16)players[player].fire=true;else players[player].dirs|=bit;}}
  for(const bit of touch){if(bit===16)players[0].fire=true;else players[0].dirs|=bit;}
  const connected=Array.from(pads||[]).filter(pad=>pad?.connected).slice(0,2);
  let reset=keys.has('F2'),select=keys.has('F1');
  connected.forEach((pad,index)=>{
    const x=Number.isFinite(pad.axes?.[0])?Math.max(-1,Math.min(1,pad.axes[0])):0;
    const y=Number.isFinite(pad.axes?.[1])?Math.max(-1,Math.min(1,pad.axes[1])):0;
    const player=players[index];
    player.dirs|=(pressed(pad,12)||y<-.3?1:0)|(pressed(pad,13)||y>.3?2:0)|(pressed(pad,14)||x<-.3?4:0)|(pressed(pad,15)||x>.3?8:0);
    player.fire||=[0,1,2,3].some(button=>pressed(pad,button));player.analogX=Math.abs(x)>.15?x:0;
    reset||=pressed(pad,9);select||=pressed(pad,8);
  });
  return {players,reset,select,gamepads:connected.length};
}

export function validateRom(file) {
  if(!file||!/\.(a26|bin|rom)$/i.test(file.name))throw Error('Choose an Atari 2600 .a26, .bin or .rom cartridge.');
  if(file.size<128||file.size>0x80000||file.size%128)throw Error('This cartridge size is not supported (128 bytes to 512 KiB, in 128-byte blocks).');
}
export async function romHash(bytes){const digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');}
