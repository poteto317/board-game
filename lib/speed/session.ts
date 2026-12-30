import {other,type Side} from '../common.ts'
import {newResultId,type Finish} from '../results.ts'
import type {Player} from '../player/identity.ts'
import {advance,deal,isPlay,place,type Match,type Pair,type Play} from './match.ts'

export type SpeedMove={round:number;generation:string}&(
  {type:'take';key:string}|{type:'ready'|'quit'|'again'}|{type:'play';play:Play}
)
type Round={
  game:{kind:'speed';outcome:{winner:Side|null;reason:string}|null}
  round:number
  starts:number|null
  ready:Side[]
  votes:Side[]
  match:Match|null
  finished?:Finish
}
export type SpeedRoom=Round&{
  sp:1
  key:string
  table:string
  controllers:Pair<string>
  hostPlayer?:Player
  guestPlayer?:Player
  invited?:Player
}

function fresh(round:number):Round{
  return {round,game:{kind:'speed',outcome:null},starts:null,ready:[],votes:[],match:null,finished:undefined}
}

export function createSpeed(key:string,hostPlayer?:Player,invited?:Player):SpeedRoom{
  return {...fresh(1),sp:1,key,table:newResultId(),controllers:[newResultId(),newResultId()],hostPlayer,invited}
}

export function validKey(key:unknown):key is string{
  return typeof key==='string'&&/^[a-f0-9]{32}$/.test(key)
}

export function validMove(v:unknown):v is SpeedMove{
  if(!v||typeof v!=='object')return false
  const m=v as SpeedMove
  if(!Number.isSafeInteger(m.round)||m.round<1||!validKey(m.generation))return false
  return m.type==='take'?validKey(m.key):m.type==='play'?isPlay(m.play):
    m.type==='ready'||m.type==='again'||m.type==='quit'
}

function finish(r:SpeedRoom,now:number,resigned=false){
  const winner=r.match?.winner
  if(winner==null)return
  r.game.outcome={winner:winner==='draw'?null:winner,reason:resigned?'投了':winner==='draw'?'同時に上がり':'すべて出し切り'}
  r.finished={id:newResultId(),at:now}
}

export function advanceRoom(r:SpeedRoom,now:number){
  if(r.finished||!r.match||!advance(r.match,now))return false
  finish(r,now)
  return true
}

// Never use the global row revision to reject a play. A change on the
// other pile is independent while the named source, phase and top match.
export function act(r:SpeedRoom,seat:Side,m:SpeedMove,now:number){
  if(m.round!==r.round)return 'conflict'
  if(m.type==='take'&&m.key===r.controllers[seat])return 'read'
  if(m.generation!==r.controllers[seat])return 'replaced'
  if(m.type==='take'){
    r.controllers[seat]=m.key
    return 'write'
  }
  if(m.type==='again'){
    if(!r.finished)return 'conflict'
    if(r.votes.includes(seat))return 'read'
    r.votes.push(seat)
    if(r.votes.length===2)Object.assign(r,fresh(r.round+1))
    return 'write'
  }
  if(r.finished)return 'conflict'
  if(m.type==='ready'){
    if(r.ready.includes(seat))return 'read'
    r.ready.push(seat)
    if(r.ready.length===2){
      r.starts=now+3000
      r.match=deal(r.starts)
    }
  }else if(m.type==='quit'){
    r.match??=deal(now)
    r.match.winner=other(seat)
    r.match.flipAt=null
    finish(r,now,true)
  }else if(m.type==='play'){
    if(!r.match||!r.starts||now<r.starts)return 'conflict'
    const fault=place(r.match,seat,m.play,now)
    if(fault)return fault==='number'||fault==='side'?'illegal':'conflict'
    finish(r,now)
  }
  return 'write'
}
