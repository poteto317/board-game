import {watchRoom} from './spectate/watch.ts'
import {audienceRequest} from './spectate/access.ts'
import {supported} from './spectate/policy.ts'
import type {Notify} from './push/types.ts'
import {availableSql,pairArgs} from './friends/active.ts'
import {friend,withinLimit} from './friends/store.ts'
import {validId} from './friends/types.ts'
import {authorize,type Actor} from './player/access.ts'
import {profileHeader,type Player} from './player/identity.ts'
import {duration,failure,reply,type Row,type Command} from './roomHttp.ts'
import {answerOffer} from './tag/answers.ts'
import {createMemory,memoryRequest,memorySnapshot,type MemoryRoom} from './memory/room.ts'
import {createBilliards,billiardsRequest,billiardsSnapshot,type BilliardsRoom} from './billiards/room.ts'
import {createBowling,bowlingRequest,bowlingSnapshot,type BowlingRoom} from './bowling/room.ts'
import type {UnoRoom} from './uno/room.ts'
import {createUno,isUnoKind,isUnoKindBlocked,isUnoState,isUnoStateBlocked,joinUno,unoHasCreateVersion,unoHasRoomVersion,unoRequest,unoSnapshot} from './uno/serverBridge.ts'
import {newSpeedRoom,recoverSpeedJoin,resumeSpeed,speedRequest} from './speed/room.ts'
import type {SpeedRoom} from './speed/session.ts'
import {speedSnapshot} from './speed/view.ts'
import {newTagRoom,tagRequest} from './tag/room.ts'
import type {TagRoom} from './tag/session.ts'
import {createHockey,hockeyRequest,hockeySnapshot,type HockeyRoom} from './hockey/room.ts'
import {createPoker,joinPoker,pokerSnapshot,pokerRequest,type PokerRoom} from './poker/room.ts'
import {createDaifugo,joinDaifugo,daifugoRequest,daifugoSnapshot,type DaifugoRoom} from './daifugo/room.ts'
import {createMahjong,joinSeat,mahjongRequest,mahjongSnapshot,type MahjongRoom} from './mahjong/room.ts'
import {appendStep,beginLine,type Line} from './replay.ts'
import {newResultId,type Finish} from './results.ts'
import { initial, play, other, games, Illegal, type Position, type Side } from './game.ts'

export type Stored = { watchId?:string, invited?:Player, hostPlayer?:Player, guestPlayer?:Player, game:Position, hostSide:Side, rematch:Side[], round:number, finished?:Finish, line?:Line }
export type RoomState=Stored|BowlingRoom|BilliardsRoom|MemoryRoom|SpeedRoom|MahjongRoom|DaifugoRoom|PokerRoom|UnoRoom|HockeyRoom
export type Snapshot = { watchId?:string, invitation?:{id:string,to:Player}, opponent?:Player, code:string, side:Side, paired:boolean, version:number, expires:number, game:Position, round:number, rematch:Side[], finished?:Finish, line?:Line }
async function digest(input:string) {
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input))
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')
}
async function limit(db:D1Database,ip:string,op:string,now:number) {
  const minute=Math.floor(now/60000)
  const key=await digest([minute,op,ip].join('/'))
  const result=await db.prepare('INSERT INTO usage (key,count,expires) VALUES (?,1,?) ON CONFLICT(key) DO UPDATE SET count=count+1 RETURNING count')
    .bind(key,now+120000).first<{count:number}>()
  return result && result.count<=(op==='create'?16:48)
}
function snapshot(row:Row,state:RoomState,identity:string,cmd?:Command){
  if('bw' in state)return bowlingSnapshot(row,state,identity)
  if('bl' in state)return billiardsSnapshot(row,state,identity)
  if('mm' in state)return memorySnapshot(row,state,identity)
  if('sp' in state)return speedSnapshot(row,state,identity,Date.now())
  if('hk' in state)return hockeySnapshot(row,state,identity,Date.now(),cmd)
  if('pk' in state)return pokerSnapshot(row,state,identity)
  if('df' in state)return daifugoSnapshot(row,state,identity)
  if(isUnoState(state))return unoSnapshot(row,state,identity)
  if('participants' in state)return mahjongSnapshot(row,state,identity)
  const opponent=identity===row.host?state.guestPlayer:state.hostPlayer
  const invitation=row.invitation&&state.invited?{id:row.invitation,to:state.invited}:undefined
  return {watchId:state.watchId,invitation,opponent,code:row.code,side:identity===row.host?state.hostSide:other(state.hostSide),paired:!!row.guest,version:row.revision,
    expires:row.expires,game:state.game,round:state.round,rematch:state.rematch,finished:state.finished,
    ...(state.finished&&state.line?{line:state.line}:{})}
}
function replySnapshot(row:Row,state:RoomState,identity:string,cmd?:Command){
  const view=snapshot(row,state,identity,cmd)
  return view?reply(view):failure('missing',404)
}
function hasValidRoomVersion(state:RoomState,cmd:Command){
  if('bw' in state)return cmd.bw===1
  if('bl' in state)return cmd.bl===1
  if('mm' in state)return cmd.mm===1
  if('sp' in state)return cmd.sp===1
  if('hk' in state)return cmd.hk===1
  if('pk' in state)return cmd.pk===1
  if('df' in state)return cmd.df===1
  if(isUnoState(state))return unoHasRoomVersion(cmd)
  if('participants' in state)return cmd.mj===1
  return true
}
function hasValidCreateVersion(cmd:Command){
  if(isUnoKind(cmd.kind))return unoHasCreateVersion(cmd)
  if(cmd.kind==='bowling')return cmd.bw===1
  if(cmd.kind==='billiards')return cmd.bl===1
  if(cmd.kind==='memory')return cmd.mm===1
  if(cmd.kind==='hockey')return cmd.hk===1
  if(cmd.kind==='poker')return cmd.pk===1
  if(cmd.kind==='daifugo')return cmd.df===1
  if(cmd.kind==='mahjong')return cmd.mj===1
  return true
}
async function answerInvitation(db:D1Database,cmd:Command,id:string,profile:Player,now:number){
  const row=await db.prepare('SELECT * FROM rooms WHERE invitation=? AND expires>?')
    .bind(cmd.inviteId,now).first<Row>()
  if(!row)return answerOffer(db,cmd,id,profile,now)
  if(!row.friendship)return failure('inviteGone',404)
  const state:RoomState=JSON.parse(row.state)
  if(isUnoStateBlocked(state))return failure('inviteGone',404)
  if(!hasValidRoomVersion(state,cmd))return failure('update',409)
  const host=row.host===id,recipient=state.invited?.tag===profile.tag
  if('sp' in state&&((cmd.op==='openInvite'&&(host||row.guest===id))||(cmd.op==='acceptInvite'&&row.guest===id&&recipient)))
    return resumeSpeed(db,row,state,cmd,id,profile,now)
  if(cmd.op==='openInvite'){
    return host||row.guest===id?replySnapshot(row,state,id,cmd):failure('denied',403)
  }
  if(cmd.op==='cancelInvite'?!host:!recipient)return failure('denied',403)
  if(row.guest){
    if(cmd.op==='acceptInvite'&&row.guest===id)return replySnapshot(row,state,id,cmd)
    return failure('conflict',409)
  }
  if(cmd.op!=='acceptInvite'){
    const result=await db.prepare('DELETE FROM rooms WHERE invitation=? AND guest IS NULL').bind(row.invitation).run()
    return result.meta.changes?reply({closed:true}):failure('conflict',409)
  }
  if(host||!state.hostPlayer)return failure('denied',403)
  if('pk' in state)joinPoker(state,id,profile,now)
  else if('df' in state)joinDaifugo(state,id,profile,now)
  else if(isUnoState(state))joinUno(state,id,profile,now)
  else if('participants' in state)joinSeat(state,id,profile)
  state.guestPlayer=profile
  const [a,b]=[state.hostPlayer.tag,profile.tag].sort()
  // The app never trusts a room number or invitation ID to prove identity.
  // An intervening withdrawal, unfriend or expiry invalidates this write.
  const joined=await db.prepare(`UPDATE rooms SET guest=?,state=?,revision=revision+1,expires=?
    WHERE invitation=? AND guest IS NULL AND revision=? AND expires>?
    AND EXISTS (SELECT 1 FROM friendships WHERE id=rooms.friendship AND accepted=1 AND a=? AND b=?)
    RETURNING *`)
    .bind(id,JSON.stringify(state),now+duration,row.invitation,row.revision,now,a,b).first<Row>()
  if(joined)return replySnapshot(joined,state,id,cmd)
  if('sp' in state){
    const resumed=await recoverSpeedJoin(db,row,state.table,cmd,id,profile)
    if(resumed)return resumed
  }
  return failure('inviteGone',409)
}

async function handle(request:Request,db:D1Database,actor:Actor|null,notify?:Notify) {
  if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')||
     Number(request.headers.get('content-length'))>2048)return failure('invalid')
  const input=await request.text()
  if(input.length>2048)return failure('invalid')
  const cmd:Command=JSON.parse(input)
  if(!cmd||typeof cmd!=='object'||Array.isArray(cmd))return failure('invalid')
  if(cmd.op==='watch')return watchRoom(db,cmd,Date.now())
  let id:string,profile:Player|undefined
  // Member seats are bound to the authenticated owner. Never fall back
  // to a device ticket on logout, session change, or failed authorization.
  if(request.headers.has(profileHeader)){
    const member=await authorize(request,db,actor)
    if(member instanceof Response)return member
    if(cmd.token!==undefined)return failure('invalid')
    id='member:'+member.owner
    profile=member.profile
  }else{
    if(typeof cmd.token!=='string'||!/^[0-9a-f]{48}$/.test(cmd.token))return failure('invalid')
    id=await digest(cmd.token)
  }
  const now=Date.now()
  const ip=request.headers.get('cf-connecting-ip')
  if(ip&&(cmd.op==='create'||cmd.op==='join') && !await limit(db,ip,cmd.op,now))return failure('limited',429)
  if(cmd.op==='create'||cmd.op==='invite'){
    if(isUnoKindBlocked(cmd.kind))return failure('invalid')
    if(!isUnoKind(cmd.kind)&&cmd.kind!=='bowling'&&cmd.kind!=='billiards'&&cmd.kind!=='memory'&&cmd.kind!=='speed'&&cmd.kind!=='tag'&&cmd.kind!=='hockey'&&cmd.kind!=='poker'&&cmd.kind!=='mahjong'&&cmd.kind!=='daifugo'&&!games.includes(cmd.kind))return failure('invalid')
    if(!hasValidCreateVersion(cmd))return failure('update',409)
    let invited:Player|undefined
    if(cmd.op==='invite'){
      if(!profile||!validId(cmd.friendId))return failure('notFriends',403)
      if(!await withinLimit(db,profile.tag,'invite',16))return failure('limited',429)
      invited=await friend(db,cmd.friendId,profile.tag)??undefined
      if(!invited)return failure('notFriends',403)
    }
    await db.batch([
      db.prepare('DELETE FROM rooms WHERE expires <= ?').bind(now),
      db.prepare('DELETE FROM usage WHERE expires <= ?').bind(now)
    ])
    if(cmd.kind==='speed')return newSpeedRoom(db,cmd,id,profile,now,invited,notify)
    if(cmd.kind==='tag')return newTagRoom(db,cmd,id,profile,now,invited,notify)
    const state:RoomState|null=cmd.kind==='hockey'?createHockey(profile,invited):
      cmd.kind==='memory'?createMemory(profile,invited):
      cmd.kind==='billiards'?createBilliards(profile,invited):
      cmd.kind==='bowling'?createBowling(profile,invited):
      isUnoKind(cmd.kind)?createUno(cmd,id,profile,invited):
      cmd.kind==='poker'?createPoker(cmd,id,profile,invited):
      cmd.kind==='daifugo'?createDaifugo(cmd,id,profile,invited):
      cmd.kind==='mahjong'?createMahjong(cmd,id,profile,invited):
      {watchId:newResultId(),hostPlayer:profile,invited,game:initial(cmd.kind,cmd.size),hostSide:0,rematch:[],round:1,line:beginLine()}
    if(!state)return failure('invalid')
    const encoded=JSON.stringify(state)
    for(let i=0;i<6;i++){
      const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
      // Re-check the relationship and both players in the insert itself.
      // Concurrent invites in either direction must not create two matches.
      const row=invited&&profile?
        await db.prepare(`INSERT OR IGNORE INTO rooms (code,host,state,revision,expires,friendship,invitation)
          SELECT ?,?,?,0,?,id,? FROM friendships
          WHERE id=? AND accepted=1 AND (a=? OR b=?)
          AND ${availableSql()} RETURNING *`)
          .bind(code,id,encoded,now+duration,crypto.randomUUID(),cmd.friendId,profile.tag,profile.tag,...pairArgs(cmd.friendId!,now)).first<Row>():
        await db.prepare('INSERT OR IGNORE INTO rooms (code,host,state,revision,expires) VALUES (?,?,?,0,?) RETURNING *')
          .bind(code,id,encoded,now+duration).first<Row>()
      if(row){
        if(invited&&profile){
          try{await notify?.(invited.tag,profile.tag,{type:'invite',game:cmd.kind})}catch{}
        }
        return replySnapshot(row,state,id)
      }
      if(invited&&!await db.prepare('SELECT 1 FROM rooms WHERE code=?').bind(code).first())return failure('alreadyInvited',409)
    }
    return failure('unavailable',503)
  }
  if(['acceptInvite','openInvite','cancelInvite','declineInvite'].includes(cmd.op)){
    if(!profile)return failure('denied',403)
    if(!validId(cmd.inviteId))return failure('invalid')
    return answerInvitation(db,cmd,id,profile,now)
  }
  if(typeof cmd.code!=='string'||!/^\d{6}$/.test(cmd.code))return failure('invalid')
  const row=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?').bind(cmd.code,now).first<Row>()
  if(!row)return failure('missing',404)
  const state:RoomState|TagRoom=JSON.parse(row.state)
  if(isUnoStateBlocked(state))return failure('missing',404)
  if(cmd.op==='audience')return supported(state)?audienceRequest(db,row,state,id,cmd):failure('missing',404)
  if('bw' in state)return bowlingRequest(db,row,state,cmd,id,profile,now)
  if('bl' in state)return billiardsRequest(db,row,state,cmd,id,profile,now)
  if('mm' in state)return memoryRequest(db,row,state,cmd,id,profile,now)
  if('sp' in state)return speedRequest(db,row,state,cmd,id,profile,now)
  if('tg' in state)return tagRequest(db,row,state,cmd,id,profile,now,notify)
  if('hk' in state)return hockeyRequest(db,row,state,cmd,id,profile,now)
  if('pk' in state)return pokerRequest(db,row,state,cmd,id,profile,now)
  if('df' in state)return daifugoRequest(db,row,state,cmd,id,profile,now)
  if(isUnoState(state))return unoRequest(db,row,state,cmd,id,profile,now)
  if('participants' in state)return mahjongRequest(db,row,state,cmd,id,profile,now)
  if(cmd.table!==undefined)return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  if((state.game.kind==='go'||state.game.kind==='shogi')&&cmd.edition!==2&&cmd.op==='join')return failure('update',409)
  const member=id===row.host||id===row.guest
  // The code/QR join flow cannot claim an invitation, even with a guest ticket.
  if(row.invitation&&!member)return failure('denied',403)
  if(cmd.op==='join'&&!member) {
    if(row.guest)return failure('full',409)
    state.guestPlayer=profile
    const joined=await db.prepare('UPDATE rooms SET guest=?,state=?,revision=revision+1,expires=? WHERE code=? AND guest IS NULL AND invitation IS NULL AND revision=? AND host=? RETURNING *')
      .bind(id,JSON.stringify(state),now+duration,row.code,row.revision,row.host).first<Row>()
    return joined?replySnapshot(joined,state,id):failure('full',409)
  }
  if(!member)return failure('denied',403)
  if(cmd.op==='read'||cmd.op==='join')return replySnapshot(row,state,id)
  if(cmd.op==='cancel'&&!row.guest&&id===row.host){
    const gone=await db.prepare('DELETE FROM rooms WHERE code=? AND host=? AND guest IS NULL').bind(row.code,id).run()
    return gone.meta.changes===1?reply({closed:true}):failure('conflict',409)
  }
  if(!row.guest||row.revision!==cmd.version)return failure('conflict',409)
  const side=id===row.host?state.hostSide:other(state.hostSide)
  if(cmd.op==='move'&&!state.game.outcome){
    if(state.game.turn!==side&&!state.game.go?.review)return failure('turn',403)
    const next=play(state.game,cmd.action,side)
    state.line=appendStep(state.line??beginLine(state.game),state.game,cmd.action,side,next)
    state.game=next
  }else if(cmd.op==='resign'&&!state.game.outcome) {
    state.line??=beginLine(state.game)
    state.game={...state.game,outcome:{winner:other(side),reason:'投了'}}
  }else if(cmd.op==='rematch'&&state.game.outcome){
    if(!state.rematch.includes(side))state.rematch.push(side)
    if(state.rematch.length===2){
      state.round++
      delete state.finished
      state.line=beginLine()
      state.rematch=[]
      state.hostSide=other(state.hostSide)
      state.game=initial(state.game.kind,state.game.go?.n)
    }
  }else return failure('invalid')
  // Attach one stable completion ID per round. Reconnecting, polling and
  // voting to replay must not create new results or change the end time.
  if(state.game.outcome&&(cmd.op==='move'||cmd.op==='resign')){
    state.finished={id:newResultId(),at:now}
  }
  // A turn only commits against the exact room and position that was read.
  // A stale result screen must not start a second match while a newer
  // invitation is pending, or create another round after removal.
  const privateRematch=cmd.op==='rematch'&&row.friendship
  const guard=privateRematch?` AND EXISTS (SELECT 1 FROM friendships WHERE id=? AND accepted=1)
    AND ${availableSql()}`:''
  const updated=await db.prepare('UPDATE rooms SET state=?,revision=revision+1,expires=? WHERE code=? AND host=? AND guest=? AND revision=?'+guard+' RETURNING *')
    .bind(JSON.stringify(state),now+duration,row.code,row.host,row.guest,row.revision,
      ...privateRematch?[row.friendship,...pairArgs(row.friendship!,now,row.code)]:[]).first<Row>()
  if(!updated&&privateRematch&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return updated?replySnapshot(updated,state,id):failure('conflict',409)
}
export async function roomApi(request:Request,db?:D1Database,actor:Actor|null=null,notify?:Notify) {
  if(!db)return failure('unavailable',503)
  try{return await handle(request,db,actor,notify)}
  catch(e){
    if(e instanceof Illegal)return e.message?reply({error:'illegal',message:e.message},400):failure('illegal')
    if(e instanceof SyntaxError)return failure('invalid')
    console.error('Room write or read failed',e instanceof Error?e.name:'database')
    return failure('unavailable',503)
  }
}
