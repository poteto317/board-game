import type {Position} from '../game.ts'
import {hintLine,type Hint} from './types.ts'
import {diskHint} from './reversi.ts'
import {fiveHint} from './gomoku.ts'
import {goHint} from './go.ts'
import {royalHint} from './royal.ts'

// Advice uses a deterministic search, not the opponent's difficulty or
// random move selection. Only a current position is needed.
export function suggest(pos:Position):Hint{
  if(pos.outcome||pos.go?.review)throw Error('A hint needs a playable position')
  let hint:Hint
  switch(pos.kind){
    case 'reversi':hint=diskHint(pos);break
    case 'gomoku':hint=fiveHint(pos);break
    case 'go':hint=goHint(pos);break
    case 'chess':case 'shogi':hint=royalHint(pos);break
  }
  hintLine(pos,hint)
  return hint
}
