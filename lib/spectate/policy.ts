import {games} from '../game.ts'
import {newResultId} from '../results.ts'
import type {Command,Row} from '../roomHttp.ts'
import type {RoomState} from '../rooms.ts'
import type {TagRoom} from '../tag/session.ts'
import {isUnoStateShape} from '../uno/exclusion.ts'

export type Room=Exclude<RoomState,{un:1}>|TagRoom
export type Decision='enable'|'disable'|'allow'|'decline'
type Phase='off'|'pending'|'declined'|'on'
type Grant={room:string;round:number;stamp:string}&(
  {phase:'off'|'declined'}|{phase:'pending';yes:string[]}|{phase:'on'}
)
export type Settings={
  room:string;round:number;stamp:string;phase:Phase;started:boolean
  host:boolean;total:number;approved:number;answered:boolean;access?:string
}

// Keep this list explicit. A future game needs its own public view before
// spectators can be enabled. A room number is never a player's identity.
export function supported(r:RoomState|TagRoom):r is Room{
  if(isUnoStateShape(r))return false
  return 'bw' in r||'bl' in r||'mm' in r||'sp' in r||'hk' in r||'tg' in r||
    'pk' in r||'df' in r||r.game.kind==='mahjong'||games.some(kind=>kind===r.game.kind)
}

export function started(row:Row,r:Room){
  if(r.game.outcome)return true
  if('hk' in r)return r.status!=='standby'
  if('tg' in r||'sp' in r||'participants' in r)return !!r.match
  return !!row.guest
}

export const tableId=(r:Room)=>'table' in r?r.table:r.watchId

export function grantFor(row:Row,r:Room):Grant{
  const grant:Grant|null=row.audience?JSON.parse(row.audience):null
  // Older board games have no table ID. Bind the first change to this
  // exact revision, then retain an independent identity across turns.
  const room=tableId(r)??grant?.room??('legacy-'+row.expires+'-'+row.revision)
  if(grant&&grant.room===room&&(grant.phase==='on'||grant.round===r.round))return grant
  return {room,round:r.round,stamp:'initial',phase:'off'}
}

function players(row:Row,r:Room){
  if('tg' in r)return r.members.map(p=>p.id)
  if('participants' in r)return r.participants.map(p=>p.id)
  return row.guest?[row.host,row.guest]:[row.host]
}

export function participant(row:Row,r:Room,id:string,cmd:Command){
  const people=players(row,r)
  const seat=people.indexOf(id)
  if(seat<0)return 'denied'
  if(tableId(r)!==cmd.table)return 'conflict'
  const generation='sp' in r?r.controllers[seat]:'tg' in r?r.members[seat].generation:undefined
  if(generation&&generation!==cmd.generation)return 'replaced'
  const grant=grantFor(row,r)
  const opponents=people.filter(p=>p!==row.host)
  const yes=grant.phase==='pending'?grant.yes:[]
  const host=id===row.host
  const settings:Settings={
    room:grant.room,round:r.round,stamp:grant.stamp,phase:grant.phase,
    host,started:started(row,r),
    total:opponents.length,approved:yes.length,answered:yes.includes(id),
    ...host&&grant.phase==='on'&&row.audience_key?{access:row.audience_key}:{}
  }
  return {settings,grant}
}

export function decide({settings:s,grant}:Exclude<ReturnType<typeof participant>,string>,id:string,cmd:Command):Grant|'conflict'|'invalid'|'denied'{
  const action=cmd.decision
  if(action!=='enable'&&action!=='disable'&&action!=='allow'&&action!=='decline')return 'invalid'
  if(s.host!==(action==='enable'||action==='disable'))return 'denied'
  if(cmd.stamp!==s.stamp||cmd.room!==s.room||cmd.round!==s.round)return 'conflict'
  const next={room:s.room,round:s.round,stamp:newResultId()}
  if(action==='enable'){
    if(s.phase!=='off'&&s.phase!=='declined')return 'conflict'
    return s.started&&s.total>0?{...next,phase:'pending',yes:[]}:{...next,phase:'on'}
  }
  if(action==='disable'){
    if(s.phase!=='on'&&s.phase!=='pending')return 'conflict'
    return {...next,phase:'off'}
  }
  if(grant.phase!=='pending'||s.answered)return 'conflict'
  if(action==='decline')return {...next,phase:'declined'}
  const yes=[...grant.yes,id]
  // The original creator can still cancel this request if the last
  // approval won the race. An old vote cannot affect a new request.
  return yes.length===s.total?
    {room:s.room,round:s.round,stamp:s.stamp,phase:'on'}:{...grant,yes}
}
