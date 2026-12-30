import {other,type Side} from '../common.ts'
import {newResultId,type Finish} from '../results.ts'
import {deal,flip,settle,start,view,type Game} from './game.ts'

type Outcome={winner:Side|null;reason:string}
export type Round={
  game:{kind:'memory';outcome:Outcome|null}
  match:Game
  settleAt?:number
  round:number
  votes:Side[]
  finished?:Finish
}

export function newRound(round:number):Round{
  return {game:{kind:'memory',outcome:null},match:start(deal(24),2,(round-1)%2),
    round,votes:[],settleAt:undefined,finished:undefined}
}

function finish(r:Round,at:number,outcome:Outcome):Round{
  return {...r,game:{kind:'memory',outcome},finished:{id:newResultId(),at}}
}

export function resolvePair(r:Round,now:number):Round{
  if(r.settleAt===undefined||now<r.settleAt)return r
  const match=settle(r.match)
  const next={...r,match,settleAt:undefined}
  if(!view(match).over)return next
  const [host,guest]=match.scores
  return finish(next,now,{winner:host===guest?null:host>guest?0:1,reason:'全組獲得'})
}

export function act(r:Round,op:string,move:unknown,seat:Side,now:number):Round|'conflict'|'turn'|'invalid'{
  if(r.settleAt!==undefined)return 'conflict'
  if(r.game.outcome){
    if(op!=='rematch')return 'invalid'
    if(r.votes.includes(seat))return r
    return r.votes.length?newRound(r.round+1):{...r,votes:[seat]}
  }
  if(op==='resign')return finish(r,now,{winner:other(seat),reason:'投了'})
  if(op!=='move')return 'invalid'
  if(seat!==r.match.turn)return 'turn'
  const match=flip(r.match,move)
  if(match===r.match)return 'invalid'
  return {...r,match,settleAt:match.open.length===2?now+2000:undefined}
}
