import {initial} from '../../lib/game.ts'
import {gomoku} from '../../lib/cpu/gomoku.ts'
import {gomokuProfile} from '../../lib/cpu/gomokuProfile.ts'
import {gomokuMove} from '../../lib/cpu/gomokuSearch.ts'
import {levels} from '../../lib/cpu/level.ts'
import {originalMove} from '../levels/match.mjs'

// The label is part of every random key, so it can never change.
export const player={
  label:'gomoku-56',
  start:initial('gomoku'),
  decideMove(pos,id,random,limits,record){
    return levels.includes(id)?originalMove(gomoku,pos,id,random,limits,record):gomokuMove(pos,gomokuProfile.index(id),{random})
  }
}
