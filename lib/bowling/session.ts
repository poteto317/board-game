import type {Side} from '../common.ts'
import type {Finish} from '../results.ts'
import {endRound,finishRound,type Outcome} from '../tableRound.ts'
import {bowl,scatter,start,validShot,winners,type Feat,type Game,type Shot} from './game.ts'

export type {Outcome} from '../tableRound.ts'
// `before` and `shot`, with the scatter already applied, replay the throw alone.
export type Last={before:boolean[];shot:Shot;n:number;knocked:number;mark:Feat}
export type Round={
  game:{kind:'bowling';outcome:Outcome|null}
  match:Game
  last?:Last
  round:number
  votes:Side[]
  finished?:Finish
}

export function newRound(round:number):Round{
  return {game:{kind:'bowling',outcome:null},match:start(2,(round-1)%2),
    round,votes:[],last:undefined,finished:undefined}
}

export function act(r:Round,op:string,move:unknown,seat:Side,now:number,
  random:()=>number=Math.random):Round|'conflict'|'turn'|'invalid'{
  const ended=endRound(r,op,seat,now,newRound)
  if(ended!=='move')return ended
  if(seat!==r.match.turn)return 'turn'
  if(!validShot(r.match,move))return 'invalid'
  const shot=scatter(move,random)
  const {game:match,knocked,mark}=bowl(r.match,shot)!
  const next={...r,match,last:{before:r.match.pins,shot,n:match.n,knocked,mark}}
  if(!match.over)return next
  const best=winners(match)
  return finishRound(next,now,{winner:best.length>1?null:best[0] as Side,reason:'10フレーム終了'})
}
