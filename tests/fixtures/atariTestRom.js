// Original synthetic video/input exercise, assembled locally. No commercial ROM.
import {assemble} from '../../src/vendor/atari2600/tests/helpers/asm';
import {frameLoop} from '../../src/vendor/atari2600/tests/helpers/machine';
export function atariTestRom(){
  return assemble(`${frameLoop('  lda #$1e\n  sta COLUPF\n  lda #4\n  sta AUDC0\n  lda #12\n  sta AUDF0\n  lda #5\n  sta AUDV0', '  lda $80\n  sta COLUBK\n  inc $80\n  lda SWCHA\n  sta $81\n  sta PF1\n  lda INPT4\n  sta $82')}\n.org $FFFC\n.word Start\n.word Start`);
}
