import {levels,type Level} from '../cpu/level.ts'
import {ongoing} from '../friends/store.ts'
import type {Player} from '../player/identity.ts'
import {newResultId,type Finish} from '../results.ts'
import {duration,failure,reply,type Command,type Row} from '../roomHttp.ts'
import {actors} from './actions.ts'
import {decide} from './cpu.ts'
import {newMatch,nextRound,step,type Match} from './match.ts'
import {formats,seats,type Format,type Seat} from './model.ts'
import {InvalidMahjong} from './round.ts'
import type {MahjongRecord} from './session.ts'
import {view,type View} from './view.ts'

export type MahjongRoom={
  table:string;game:{kind:'mahjong';outcome?:true};round:number
  hostPlayer?:Player;invited?:Player;guestPlayer?:Player
  participants:{id:string;name:string}[];people:number;level:Level;format:Format
  match?:Match;finished?:Finish;votes:Seat[]
}
export type MahjongSnapshot={
  table:string;game:{kind:'mahjong';outcome?:true};round:number;code:string;version:number;expires:number
  seat:Seat;names:string[];people:number;level:Level;format:Format;paired:boolean
  invitation?:{id:string;to:Player};opponent?:Player;view?:View;votes:Seat[];record?:MahjongRecord;tick:boolean
}

export function createMahjong(cmd:Command,id:string,profile?:Player,invited?:Player):MahjongRoom|null{
  const {people=2,format='single',level='normal'}=cmd
  if(![2,3,4].includes(people)||invited&&people!==2||!levels.includes(level)||
    typeof format!=='string'||!Object.prototype.hasOwnProperty.call(formats,format))return null
  return {table:newResultId(),game:{kind:'mahjong'},round:1,participants:[{id,name:profile?.name??'ゲスト1'}],
    hostPlayer:profile,invited,people,level,format,votes:[]}
}
export function joinSeat(room:MahjongRoom,id:string,profile?:Player){
  room.participants.push({id,name:profile?.name??'ゲスト'+(room.participants.length+1)})
  if(room.participants.length===room.people)room.match=newMatch(room.format)
}
function bot(room:MahjongRoom){
  return room.match&&actors(room.match.round).find(s=>s>=room.people)
}
function progress(room:MahjongRoom,now:number){
  // Limit work per request even across a long run of CPU calls. A participant
  // can request the next batch without the ability to choose any CPU action.
  for(let i=0;i<6;i++){
    const seat=bot(room)
    if(seat===undefined)break
    const d=decide(view(room.match!.round,seat),room.level)
    room.match=step(room.match!,seat,d.option.key)
  }
  if(room.match?.done&&!room.finished){
    room.game.outcome=true
    room.finished={id:newResultId(),at:now}
  }
}

export function mahjongSnapshot(row:Row,r:MahjongRoom,id:string):MahjongSnapshot{
  const seat=r.participants.findIndex(p=>p.id===id) as Seat
  if(!seats.includes(seat))throw new InvalidMahjong()
  const {people,format,level,table,round,match,votes,game}=r
  const names=r.participants.map(p=>p.name)
  if(match)for(let s=people;s<4;s++)names.push('CPU '+(s-people+1))
  const record:MahjongRecord|undefined=match?.done&&r.finished?{
    ...r.finished,v:1,anchor:0,mode:'online',people,format,level,seat,
    logs:[...match.past,match.log],points:match.round.points,quit:match.round.result?.quit
  }:undefined
  return {people,format,level,table,round,votes,game,names,seat,record,
    code:row.code,version:row.revision,expires:row.expires,paired:!!match,tick:bot(r)!==undefined,
    invitation:row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined,
    opponent:row.invitation?(seat===0?r.guestPlayer:r.hostPlayer):undefined,
    view:match?view(match.round,seat):undefined}
}

// The same six-digit code can be reused after expiration. A room-specific ID
// plus a compare-and-swap revision binds each write to this exact game.
async function commit(db:D1Database,row:Row,r:MahjongRoom,now:number,privateReplay=false){
  const guard=privateReplay?` AND EXISTS (SELECT 1 FROM friendships WHERE id=? AND accepted=1)
    AND NOT EXISTS (SELECT 1 FROM rooms WHERE friendship=? AND code<>? AND expires>? AND ${ongoing})`:''
  return db.prepare(`UPDATE rooms SET guest=?,state=?,revision=revision+1,expires=?
    WHERE code=? AND host=? AND revision=? AND expires>? AND json_extract(state,'$.table')=?`+guard+' RETURNING *')
    .bind(r.participants[1]?.id??null,JSON.stringify(r),now+duration,
      row.code,row.host,row.revision,now,r.table,
      ...privateReplay?[row.friendship,row.friendship,row.code,now]:[]).first<Row>()
}

export async function mahjongRequest(db:D1Database,row:Row,r:MahjongRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.mj!==1)return failure('update',409)
  if(cmd.table!==undefined&&cmd.table!==r.table)return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  const seat=r.participants.findIndex(p=>p.id===id) as Seat
  if(!seats.includes(seat)){
    if(cmd.op!=='join'||row.invitation||cmd.table!==undefined)return failure('denied',403)
    if(r.match||r.participants.length>=r.people)return failure('full',409)
    joinSeat(r,id,profile)
    const joined=await commit(db,row,r,now)
    return joined?reply(mahjongSnapshot(joined,r,id)):failure('conflict',409)
  }
  if(cmd.op==='join'||cmd.op==='read')return reply(mahjongSnapshot(row,r,id))
  if(cmd.table!==r.table||cmd.version!==row.revision)return failure('conflict',409)
  if(cmd.op==='cancel'&&!r.match&&!row.invitation&&seat===0){
    const result=await db.prepare(`DELETE FROM rooms WHERE code=? AND host=? AND revision=? AND json_extract(state,'$.table')=?`)
      .bind(row.code,id,row.revision,r.table).run()
    return result.meta.changes===1?reply({closed:true}):failure('conflict',409)
  }
  const m=r.match
  if(!m)return failure('invalid')
  const rematch=cmd.op==='rematch'
  try{
    if(cmd.op==='move'){
      if(!actors(m.round).includes(seat))return failure('turn',403)
      if(typeof cmd.key!=='string'||cmd.key==='resign')return failure('invalid')
      r.match=step(m,seat,cmd.key)
    }else if(cmd.op==='resign'&&!m.round.result){
      r.match=step(m,seat,'resign')
    }else if((rematch&&m.done||cmd.op==='next'&&!m.done)&&m.round.result){
      if(r.votes.includes(seat))return reply(mahjongSnapshot(row,r,id))
      r.votes.push(seat)
      if(r.votes.length===r.people){
        r.votes=[]
        if(rematch){
          r.round++
          delete r.game.outcome
          delete r.finished
          r.match=newMatch(r.format)
        }else r.match=nextRound(m)
      }
    }else if(cmd.op!=='tick'||bot(r)===undefined)return failure('invalid')
    progress(r,now)
  }catch(error){
    if(error instanceof InvalidMahjong)return failure('invalid')
    throw error
  }
  const protect=rematch&&!!row.friendship
  const next=await commit(db,row,r,now,protect)
  if(!next&&protect&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return next?reply(mahjongSnapshot(next,r,id)):failure('conflict',409)
}
