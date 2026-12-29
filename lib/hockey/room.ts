import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {commitRoom} from '../roomTable.ts'
import type {Player} from '../player/identity.ts'
import type {Side} from './physics.ts'
import {elapsed,interrupted,updateHockey,validMove,type HockeyRoom} from './session.ts'

export {createHockey,type HockeyRoom} from './session.ts'
export type HockeySnapshot=ReturnType<typeof hockeySnapshot>

export function hockeySnapshot(row:Row,r:HockeyRoom,id:string,now:number,cmd?:Pick<Command,'known'|'summary'>){
  const seat:Side=row.host===id?0:1
  const invitation=row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined
  const {hk,table,game,round,run,status,reason,pausedBy,ready,votes,finished,rink,frame}=r
  const owner=(row.host===id||row.guest===id)&&id.startsWith('member:')
  const recording:{film?:string;filmDeferred?:boolean}={}
  if(owner&&finished&&finished.id!==cmd?.known&&r.tape?.data){
    if(cmd?.summary===true)recording.filmDeferred=true
    else recording.film=r.tape.data
  }
  return {hk,code:row.code,table,seat,version:row.revision,expires:row.expires,paired:!!row.guest,
    opponent:seat?r.hostPlayer:r.guestPlayer,invitation,game,round,run,status,reason,pausedBy,ready,votes,
    finished,...recording,rink,frame,ack:frame+r.queue[seat].length,elapsed:elapsed(r,now)}
}

async function cancel(db:D1Database,row:Row,table:string,now:number){
  if(row.guest||row.invitation)return failure('conflict',409)
  const gone=await db.prepare(`DELETE FROM rooms WHERE code=? AND host=? AND revision=? AND guest IS NULL
    AND expires>? AND json_extract(state,'$.table')=?`).bind(row.code,row.host,row.revision,now,table).run()
  return gone.meta.changes===1?reply({closed:true}):failure('conflict',409)
}

export async function hockeyRequest(db:D1Database,row:Row,r:HockeyRoom,cmd:Command,id:string,profile:Player|undefined,now:number):Promise<Response>{
  if(cmd.hk!==1)return failure('update',409)
  const member=row.host===id||row.guest===id
  if(!member&&(row.invitation||cmd.op!=='join'))return failure('denied',403)
  if(cmd.table!==r.table&&(cmd.op!=='join'||cmd.table!==undefined))
    return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  if(!member){
    if(row.guest)return failure('full',409)
    r.guestPlayer=profile
    const joined=await commitRoom(db,row,r,id,now)
    return joined?reply(hockeySnapshot(joined,r,id,now,cmd)):failure('full',409)
  }
  if(cmd.op==='cancel')return cancel(db,row,r.table,now)
  const read=cmd.op==='join'||cmd.op==='read'
  if(!read&&cmd.op!=='rink')return failure('invalid')
  const move=cmd.move
  const seat=row.host===id?0:1
  for(let i=0;i<4;i++){
    let rematch=false
    if(read){
      if(!interrupted(r,now))return reply(hockeySnapshot(row,r,id,now,cmd))
    }else{
      if(!row.guest)return failure('conflict',409)
      if(!validMove(move))return failure('invalid')
      const result=updateHockey(r,seat,move,now)
      if(result==='conflict')return failure('conflict',409)
      if(result==='read')return reply(hockeySnapshot(row,r,id,now,cmd))
      rematch=move.type==='again'&&!!row.friendship
    }
    const updated=await commitRoom(db,row,r,row.guest,now,rematch)
    if(updated)return reply(hockeySnapshot(updated,r,id,now,cmd))
    // Simultaneous inputs legitimately race. Reapply to the latest checkpoint
    // only while both seat identities and the original table still match.
    now=Date.now()
    const next=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?').bind(row.code,now).first<Row>()
    if(!next||next.host!==row.host||next.guest!==row.guest)return failure('missing',404)
    const newer:HockeyRoom=JSON.parse(next.state)
    if(newer.hk!==1||newer.table!==r.table)return failure('missing',404)
    if(rematch&&next.revision===row.revision)return failure('noRematch',409)
    row=next
    r=newer
  }
  return failure('conflict',409)
}
