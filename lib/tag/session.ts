import {newResultId,type Finish} from '../results.ts'
import type {Player} from '../player/identity.ts'
import {actorIds,courseIds,defaults,hz,seconds,type ActorId,type Options} from './catalog.ts'
import {createMatch,initialIt,step,type Match} from './match.ts'
import {stand,type Input} from './motion.ts'

type Member={
  id:string;profile?:Player;actor:ActorId;ready:boolean
  settings:number;generation:string;ack:number;input:Input;until:number
}
export type Offer={id:string;friend:string;to:Player;accepted:boolean;expires:number}
export type TagRoom={
  privateRoom:boolean;offers:Offer[]
  tg:1;round:1;table:string;key:string
  game:{kind:'tag';outcome?:{winner:null;reason:string}}
  members:Member[];options:Options;started:number;match?:Match;finished?:Finish
}
export type Move=
  |{type:'take';key:string}
  |({type:'run';seq:number}&Input)
  |{type:'actor';actor:ActorId}
  |{type:'ready';ready:boolean}
  |({type:'options'}&Options)
  |{type:'start'|'leave'|'close'}

export function pendingOffers(r:TagRoom,now:number){
  return r.offers.filter(o=>!o.accepted&&o.expires>now)
}
export function full(r:TagRoom,now:number){
  return r.members.length+pendingOffers(r,now).length>=4
}

export function addMember(r:TagRoom,id:string,profile?:Player){
  r.members.push({id,profile,actor:actorIds[r.members.length],ready:false,
    settings:0,generation:newResultId(),ack:0,input:stand,until:-3*hz})
}
export function createTag(id:string,profile?:Player):TagRoom{
  const r:TagRoom={privateRoom:false,offers:[],tg:1,game:{kind:'tag'},round:1,table:newResultId(),key:'',
    members:[],started:0,options:{...defaults}}
  addMember(r,id,profile)
  return r
}

export function validKey(key:unknown):key is string{
  return typeof key==='string'&&/^[a-f0-9]{32}$/.test(key)
}
export function validMove(value:unknown):value is Move{
  const m=value as Move|undefined
  switch(m?.type){
    case 'take':return validKey(m.key)
    case 'actor':return actorIds.includes(m.actor)
    case 'options':return courseIds.includes(m.course)&&seconds.includes(m.seconds)
    case 'ready':return typeof m.ready==='boolean'
    case 'run':return Number.isSafeInteger(m.seq)&&m.seq>0&&typeof m.dash==='boolean'
      &&[m.x,m.y].every(n=>Number.isFinite(n)&&Math.abs(n)<=1)
    case 'start':case 'leave':case 'close':return true
    default:return false
  }
}

// Advance from a committed checkpoint. A request can never move an earlier
// frame. Reading after everyone went offline also settles the final tag.
export function catchUp(r:TagRoom,now:number){
  const m=r.match
  if(!m||r.finished)return
  const tick=Math.min(m.limit,Math.floor((now-r.started)*hz/1000))
  while(m.tick<tick)step(m,r.members.map(p=>m.tick<p.until?p.input:stand))
  if(m.tick===m.limit){
    r.finished={id:newResultId(),at:r.started+r.options.seconds*1000}
    r.game.outcome={winner:null,reason:'時間切れ'}
  }
}

export function act(r:TagRoom,seat:number,move:Move,now:number){
  const p=r.members[seat]
  if(move.type==='take'){
    p.generation=move.key
    p.input=stand
    p.ack=0
    p.until=-3*hz
    return 'write'
  }
  if(move.type==='run'){
    if(!r.match)return 'conflict'
    if(move.seq<=p.ack)return 'read'
    if(move.seq!==p.ack+1)return 'conflict'
    const {x,y,dash}=move
    const len=Math.max(1,Math.hypot(x,y))
    p.input={x:x/len,y:y/len,dash}
    p.ack=move.seq
    p.until=r.match.tick+15
    return 'write'
  }
  if(r.match)return 'conflict'
  if(move.type==='actor'){
    if(p.actor!==move.actor){p.ready=false;p.settings++}
    p.actor=move.actor
  }else if(move.type==='ready'){
    if(p.ready!==move.ready)p.settings++
    p.ready=move.ready
  }else if(move.type==='leave'){
    if(seat===0)return 'denied'
    r.offers=r.offers.filter(o=>o.to.tag!==p.profile?.tag)
    r.members.splice(seat,1)
    return 'leave'
  }else if(seat!==0)return 'denied'
  else if(move.type==='close')return 'close'
  else if(move.type==='options'){
    if(r.options.course!==move.course||r.options.seconds!==move.seconds){
      r.options={course:move.course,seconds:move.seconds}
      for(const member of r.members){member.ready=false;member.settings++}
    }
  }else if(move.type==='start'){
    if(r.members.length<2||pendingOffers(r,now).length||r.members.slice(1).some(member=>!member.ready))return 'conflict'
    r.started=now+3000
    r.match=createMatch(r.options,r.members.map(member=>member.actor),initialIt(r.members.length))
  }
  return 'write'
}
