import {createHash} from 'node:crypto'
import {initial,play} from '../../lib/game.ts'
import {budget} from '../../lib/cpu/search.ts'
import {royal} from '../../lib/cpu/royal.ts'
import {levels} from '../../lib/cpu/level.ts'
import {profileIndex} from '../../lib/cpu/chessProfile.ts'
import {profileMove} from '../../lib/cpu/chessSearch.ts'

const start=initial('chess')

// Every move has its own stream for each trial, colour, ply and role. A long
// search can draw more numbers without shifting any other move or trial.
export function trialRandom(key,index,seat){
  return (ply,role)=>{
    let block=0,data,offset=0
    return ()=>{
      if(!data||offset===data.length){
        data=createHash('shake256',{outputLength:256})
          .update(JSON.stringify([key,index,seat,ply,role,block++])).digest()
        offset=0
      }
      offset+=4
      return data.readUInt32LE(offset-4)/4294967296
    }
  }
}

// The three original CPUs stop by the clock. With limits, the clock counts
// how often it was read, so the same position always gets the same effort.
export function decideMove(pos,id,random,limits,record){
  if(!levels.includes(id))return profileMove(pos,profileIndex(id),{random})
  let checks=0
  const clock=()=>{checks++;return limits?checks:performance.now()}
  const search=budget(id,{random,time:limits?.[id]},clock)
  const decision=royal(pos,search)
  record?.({id,ply:pos.ply,checks:checks-1,depth:search.completed,expired:search.expired()})
  return decision
}

// Points are half points for the first player: 0, 1 or 2.
export function game(ids,seat,random,limits,record){
  let pos=start
  while(!pos.outcome){
    const role=pos.turn===seat?0:1
    pos=play(pos,decideMove(pos,ids[role],random(pos.ply,role),limits,record).move)
  }
  const {winner}=pos.outcome
  return winner===null?1:winner===seat?2:0
}

export function duel(player,opponent,key,index,limits,record){
  return [0,1].map(seat=>game([player,opponent],seat,trialRandom(key,index,seat),limits,record))
}
