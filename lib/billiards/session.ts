import {other,type Side} from '../common.ts'
import {newResultId,type Finish} from '../results.ts'
import {placed,rack,shoot,validMove,type Game} from './game.ts'
import type {Balls,Shot} from './physics.ts'

export type Outcome={winner:Side|null;reason:string}
// `before` already holds the placed cue ball, so it replays the shot alone.
export type Last={before:Balls;shot:Shot;n:number}
export type Round={
  game:{kind:'billiards';outcome:Outcome|null}
  match:Game
  last?:Last
  round:number
  votes:Side[]
  finished?:Finish
}

export function newRound(round:number):Round{
  return {game:{kind:'billiards',outcome:null},match:rack(2,((round-1)%2) as Side),
    round,votes:[],last:undefined,finished:undefined}
}

function finish(r:Round,at:number,outcome:Outcome):Round{
  return {...r,game:{kind:'billiards',outcome},finished:{id:newResultId(),at}}
}

export function act(r:Round,op:string,move:unknown,seat:Side,now:number):Round|'conflict'|'turn'|'invalid'{
  if(r.game.outcome){
    if(op!=='rematch')return 'invalid'
    if(r.votes.includes(seat))return r
    return r.votes.length?newRound(r.round+1):{...r,votes:[seat]}
  }
  if(op==='resign')return finish(r,now,{winner:other(seat),reason:'投了'})
  if(op!=='move')return 'invalid'
  if(seat!==r.match.turn)return 'turn'
  if(!validMove(r.match,move))return 'invalid'
  const before=placed(r.match.balls,move)
  const shot={dx:move.dx,dy:move.dy,power:move.power}
  const match=shoot(r.match,move)!.game
  const next={...r,match,last:{before,shot,n:match.shots}}
  return match.over?finish(next,now,{winner:match.winner,reason:'8番'}):next
}
