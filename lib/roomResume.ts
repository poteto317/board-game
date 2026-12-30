import type {RoomKind} from './roomKinds.ts'
import type {SpeedSnapshot} from './speed/view.ts'
import {resultFor as speedResult,saveSpeed,speedSaveStatus} from './speed/records.ts'
import type {TagSnapshot} from './tag/room.ts'
import type {HockeySnapshot} from './hockey/room.ts'
import type {Snapshot} from './rooms.ts'
import type {PokerSnapshot} from './poker/room.ts'
import type {DaifugoSnapshot} from './daifugo/room.ts'
import type {MahjongSnapshot} from './mahjong/room.ts'
import {activeBook} from './player/book.ts'
import {resultFor,saveTag} from './tag/records.ts'

export type Resume={code:string;expires:number;game:{kind:RoomKind};token?:string;inviteId?:string;table?:string}
export type RoomTarget=Partial<Pick<Resume,'code'|'table'|'inviteId'|'token'>>
type Live=(Snapshot|SpeedSnapshot|TagSnapshot|HockeySnapshot|MahjongSnapshot|DaifugoSnapshot|PokerSnapshot)&{token:string}
export const seatKey='banbiyori-seat-v1'

// Only a live seat (including a pending next hand) and one unconfirmed
// join can be resumed here. No snapshot or guest ticket goes to disk.
let guest:Resume|null=null
let voting:{round:number;seat:number}|null=null
let joining:{code:string;token:string;expires:number}|null=null
export function clearGuestSeats(){
  guest=null
  voting=null
  joining=null
}

export function roomData(room:Live,signed:boolean):Resume{
  const {code,expires,game}=room
  const invitation='invitation' in room?room.invitation:undefined
  return {code,expires,game:{kind:game.kind},
    ...('table' in room?{table:room.table}:{}),
    ...(signed?invitation?{inviteId:invitation.id}:{}:{token:room.token})}
}

function lastRoom():Resume|null{
  const player=activeBook()
  if(!player)return guest
  try{
    const saved=JSON.parse(player.read(seatKey)??'null')
    return saved?.game?.kind&&/^\d{6}$/.test(saved.code)?saved:null
  }catch{return null}
}
// Only extend an existing seat. A late checkpoint must not restore a
// cleared guest ticket or overwrite a different room with the same code.
type SpeedSeat=SpeedSnapshot&{token:string}
export function refreshTagSeat(room:TagSnapshot&{token:string}){extendSeat(room)}
export function refreshSpeedSeat(room:SpeedSeat){extendSeat(room)}
function extendSeat(room:(TagSnapshot|SpeedSnapshot)&{token:string}){
  const saved=lastRoom()
  if(!saved||saved.game.kind!==room.game.kind||saved.code!==room.code||saved.table!==room.table||
    (saved.token&&saved.token!==room.token)||room.game.outcome||room.expires<=saved.expires)return
  const updated={...saved,expires:room.expires}
  const player=activeBook()
  if(player)player.write(seatKey,JSON.stringify(updated))
  else guest=updated
}
// Most changes just move the expiry by a fraction of a second. Measure
// from the last persisted seat, not the preceding move. Always process
// results, votes, transitions and retries with no usable seat immediately.
export function updateSpeedSeat(previous:SpeedSeat,room:SpeedSeat){
  const player=activeBook()
  if(player&&!room.game.outcome&&room.round===previous.round&&room.paired===previous.paired&&
    !previous.game.outcome&&room.status===previous.status&&!player.hasConflict(seatKey)){
    const saved=lastRoom()
    if(saved?.game.kind==='speed'&&saved.code===room.code&&saved.table===room.table&&
      room.expires>=saved.expires&&room.expires-saved.expires<60000)return true
  }
  return rememberRoom(room)
}

export function loadRoom(){
  const resume=lastRoom()
  if(resume&&!(resume.expires>Date.now())){
    clearRoom(resume)
    return {resume:null}
  }
  return {resume}
}

// React only needs the label and deadline. Re-read the current ticket on use.
export type RoomSummary=Omit<Resume,'token'>
export function roomSummary(room=loadRoom().resume):RoomSummary|null{
  if(!room)return null
  const {code,game,expires,inviteId,table}=room
  return {code,game,expires,...(inviteId?{inviteId}:{}),...(table?{table}:{})}
}

// A new room can reuse the same six digits before an old request fails.
export function clearRoom(target:RoomTarget){
  const player=activeBook(),saved=lastRoom()
  if(!player&&joining&&joining.code===target.code&&joining.token===target.token)joining=null
  if(!saved)return true
  if(target.inviteId){
    if(saved.inviteId!==target.inviteId)return true
  }else if(!target.code||saved.code!==target.code||saved.table!==target.table||
    (saved.token&&saved.token!==target.token))return true
  if(player)return player.write(seatKey,null)
  guest=null
  voting=null
  return true
}
export function cancelSeat(room:Live){clearRoom(room)}
export function ticketFor(code:string){
  if(activeBook())return null
  const {resume:last}=loadRoom()
  if(last?.code===code&&last.token)return last.token
  if(joining&&joining.expires<=Date.now())joining=null
  return joining?.code===code?joining.token:null
}
export function rememberTicket(code:string,token:string){
  if(!activeBook())joining={code,token,expires:Date.now()+86400000}
  return true
}
export function speedVotePending(room:Live){
  return 'sp' in room&&room.status==='over'&&room.votes.includes(room.seat)
}

export function keepSpeedSeat(room:SpeedSnapshot&{token:string}){
  return keepRealtimeSeat(room)
}

export function hockeyVotePending(room:Live){
  return 'hk' in room&&room.status==='over'&&room.votes.includes(room.seat)
}
export function pokerVotePending(room:Live){
  return 'pk' in room&&!!room.game.outcome&&room.votes.includes(room.seat)
}
// Keep the seat while the vote is in flight in case the response is lost.
// On resume the server must confirm the vote or a new live hand.
export function keepPokerSeat(room:PokerSnapshot&{token:string}){
  if(room.game.outcome&&!activeBook()){
    guest=roomData(room,false)
    voting={round:room.round,seat:room.seat}
  }
}
// A lost reply can hide a successful rematch. Members keep only the room
// coordinates. Guest tickets stay in memory and cannot reopen a past score.
export function keepHockeySeat(room:HockeySnapshot&{token:string}){
  return keepRealtimeSeat(room)
}
function keepRealtimeSeat(room:(SpeedSnapshot|HockeySnapshot)&{token:string}){
  if(room.status!=='over')return true
  const player=activeBook()
  if(player)return player.write(seatKey,JSON.stringify(roomData(room,true)))
  guest=roomData(room,false)
  voting=null
  joining=null
  return true
}
export function rememberRoom(room:Live){
  // A confirmed match can arrive while the page is hidden, or in the
  // initial read on re-entry. Queue the score before releasing its seat.
  if('sp' in room&&room.game.outcome){
    if(activeBook()){
      if(!room.board||!room.finished)return false
      const result=speedResult(room.board,room.seat,'online',room.finished)
      if(!saveSpeed(result))return false
      if(speedSaveStatus(result)!=='saved')return keepSpeedSeat(room)
    }
    return speedVotePending(room)?keepSpeedSeat(room):clearRoom(room)
  }
  if('tg' in room&&room.game.outcome){
    if(activeBook()&&room.match&&room.finished){
      const result=resultFor(room.match,room.seat,'online',room.finished)
      if(!result||!saveTag(result))return false
    }
    return clearRoom(room)
  }
  // Pending invitations can be reopened in Friends. Keep the previous game.
  if('invitation' in room&&room.invitation&&!room.paired)return true
  if('hk' in room&&room.game.outcome)return hockeyVotePending(room)?keepHockeySeat(room):clearRoom(room)
  const player=activeBook()
  if(player)return player.write(seatKey,JSON.stringify(roomData(room,true)))
  if(room.game.outcome&&!pokerVotePending(room)){
    // A poll can carry only another seat's vote while our conflicting
    // vote is being retried. Its response may be the last one we see.
    if('pk' in room&&voting&&voting.round===room.round&&voting.seat===room.seat&&
      guest?.table===room.table&&guest?.code===room.code&&guest.token===room.token)return true
    return clearRoom(room)
  }
  voting=null
  joining=null
  guest=roomData(room,false)
  return true
}
