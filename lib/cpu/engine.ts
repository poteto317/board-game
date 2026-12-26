import type {Position,Action} from '../game.ts'
import type {Decision} from './decision.ts'
import type {Level} from './level.ts'
import {budget,type Options} from './search.ts'
import {reversi} from './reversi.ts'
import {gomoku} from './gomoku.ts'
import {go} from './go.ts'
import {royal} from './royal.ts'

export function choose(pos:Position,level:Level,options:Options={}):Action{
  return decide(pos,level,options).move
}

export function decide(pos:Position,level:Level,options:Options={}):Decision{
  if(pos.outcome||pos.go?.review)throw Error('The game is not waiting for a move')
  const search=budget(level,options)
  switch(pos.kind){
    case 'reversi':return reversi(pos,search)
    case 'gomoku':return gomoku(pos,search)
    case 'go':return go(pos,search)
    case 'chess':
    case 'shogi':return royal(pos,search)
  }
}
