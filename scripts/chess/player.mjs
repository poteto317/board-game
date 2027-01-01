import {initial} from '../../lib/game.ts'
import {levels} from '../../lib/cpu/level.ts'
import {royal} from '../../lib/cpu/royal.ts'
import {profileIndex} from '../../lib/cpu/chessProfile.ts'
import {profileMove} from '../../lib/cpu/chessSearch.ts'
import {originalMove} from '../levels/match.mjs'

// The label is part of every random key, so it can never change.
export const player={
  label:'chess-55',
  start:initial('chess'),
  decideMove(pos,id,random,limits,record){
    return levels.includes(id)?originalMove(royal,pos,id,random,limits,record):profileMove(pos,profileIndex(id),{random})
  }
}
