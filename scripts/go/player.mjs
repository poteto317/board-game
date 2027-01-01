import {initial,play} from '../../lib/game.ts'
import {go} from '../../lib/cpu/go.ts'
import {goProfile} from '../../lib/cpu/goProfile.ts'
import {goMove} from '../../lib/cpu/goSearch.ts'
import {levels} from '../../lib/cpu/level.ts'
import {workerTime} from '../../lib/cpu/search.ts'
import {originalMove} from '../levels/match.mjs'
import {settle} from './referee.mjs'

const pass={control:'pass',to:-1}
function decideMove(pos,id,random,limits,record){
  return levels.includes(id)?originalMove(go,pos,id,random,limits,record):
    goMove(pos,goProfile.index(id),{random,...(limits?{}:{time:workerTime})})
}

// The label is part of every random key, so it can never change.
export const player={
  label:'go-57',
  start:initial('go'),
  decideMove,
  // In the game every CPU answers a pass with a pass, because a person who
  // passes wants to count. Here that would reward whoever passes first, so
  // the other CPU may play on. Two passes in a row end the game.
  playGame({ids,seat,random,limits,record,board=9}){
    let pos=initial('go',board)
    while(!pos.go.review){
      const role=pos.turn===seat?0:1,view={...pos,go:{...pos.go,passes:0}}
      const move=pos.ply>=3*board*board?pass:decideMove(view,ids[role],random(pos.ply,role),limits,record).move
      pos=play(pos,move)
    }
    return settle(pos).outcome.winner===seat?2:0
  }
}
