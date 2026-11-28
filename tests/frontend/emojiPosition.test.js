import {expect,it} from 'vitest';
import {clampEmojiPosition} from '../../src/emojiPosition';

it('keeps a restored desktop position reachable after resizing to a phone pane',()=>{
  expect(clampEmojiPosition({x:1200,y:800},46,46,374,700)).toEqual({x:320,y:646});
  expect(clampEmojiPosition({x:-50,y:-20},350,600,374,700)).toEqual({x:8,y:8});
});
it('rejects non-finite saved coordinates without producing invalid CSS',()=>{
  expect(clampEmojiPosition({x:Infinity,y:'bad'},46,46,374,700)).toEqual({x:8,y:8});
});
