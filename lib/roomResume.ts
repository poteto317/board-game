import type {GameKind} from './game.ts'
import type {Snapshot} from './rooms.ts'
import type {MahjongSnapshot} from './mahjong/room.ts'
import {activeBook} from './player/book.ts'
import {currentTemporary,read,readPersisted,removeMatching,write} from './training/cache.ts'

export type Resume={code:string;expires:number;game:{kind:GameKind};token?:string;inviteId?:string;table?:string}
export type RoomTarget=Partial<Pick<Resume,'code'|'table'|'inviteId'|'token'>>
type Live=(Snapshot|MahjongSnapshot)&{token:string}
const key='banbiyori-seat-v1'

// Member seats are authenticated by the server. A Mahjong resume never
// needs hidden tiles, the complete record, or another player's identity.
export function roomData(room:Live,signed:boolean):Resume{
  if(!signed&&!('table' in room))return room // legacy guest results use the full public board
  const {code,expires,game,invitation}=room
  return {code,expires,game:{kind:game.kind},
    ...('table' in room?{table:room.table}:{}),
    ...(signed?invitation?{inviteId:invitation.id}:{}:{token:room.token})}
}
function decode<T>(name:string):T|null{
  const raw=currentTemporary(name)?read(name):readPersisted(name)
  if(raw)try{return JSON.parse(raw) as T}catch{}
  return null
}
export function loadRoom():{resume:Resume|null;finished?:Snapshot}{
  const resume=decode<Resume|Snapshot>(key)
  if(!resume?.game?.kind||!/^\d{6}$/.test(resume.code))return {resume:null}
  if('side' in resume&&resume.game.outcome)return {resume,finished:resume}
  return {resume}
}
// The same six digits can point to a new table by the time a failure
// arrives. Match the request, not the page URL, against each stored copy.
export function clearRoom(target:RoomTarget){
  return removeMatching(key,raw=>{
    const saved=JSON.parse(raw) as Resume
    if(target.inviteId)return saved.inviteId===target.inviteId
    return !!target.code&&saved.code===target.code&&saved.table===target.table&&
      (!saved.token||saved.token===target.token)
  })
}
export function cancelSeat(room:Live){
  clearRoom(room)
  if(!activeBook())removeMatching('seat-'+room.code,raw=>JSON.parse(raw)===room.token)
}
export function ticketFor(code:string){
  if(activeBook())return null
  const last=loadRoom().resume
  if(last?.code===code&&last.token)return last.token
  return decode<string>('seat-'+code)
}
export function rememberTicket(code:string,token:string|null){
  return !!activeBook()||write('seat-'+code,token?JSON.stringify(token):'')
}
export function rememberRoom(room:Live){
  // Pending invitations can be reopened in Friends. Keep the previous game.
  if(room.invitation&&!room.paired)return true
  const saved=write(key,JSON.stringify(roomData(room,!!activeBook())))
  return rememberTicket(room.code,room.token)&&saved
}
