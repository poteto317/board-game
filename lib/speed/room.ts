import type {Player} from '../player/identity.ts'
import type {Notify} from '../push/types.ts'
import {availableSql,pairArgs} from '../friends/active.ts'
import {duration,failure,reply,type Row,type Command} from '../roomHttp.ts'
import {commitRoom} from '../roomTable.ts'
import {act,advanceRoom,createSpeed,validKey,validMove,type SpeedRoom} from './session.ts'
import {speedSnapshot} from './view.ts'

export async function newSpeedRoom(db:D1Database,cmd:Command,id:string,profile:Player|undefined,now:number,invited?:Player,notify?:Notify){
  if(cmd.sp!==1)return failure('update',409)
  if(!validKey(cmd.key))return failure('invalid')
  const room=createSpeed(cmd.key,profile,invited)
  const friend=invited&&profile?cmd.friendId:null
  const args=friend?[friend,profile!.tag,profile!.tag,...pairArgs(friend,now)]:[]
  const guard=friend?` AND EXISTS(SELECT 1 FROM friendships WHERE id=? AND accepted=1 AND (a=? OR b=?)) AND ${availableSql()}`:''
  // The retry key belongs to this host. The table ID is separate and public.
  const own="host=? AND expires>? AND json_extract(state,'$.sp')=1 AND json_extract(state,'$.key')=?"
  for(let i=0;i<6;i++){
    const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
    const row=await db.prepare(`INSERT OR IGNORE INTO rooms (code,host,state,revision,expires,friendship,invitation)
      SELECT ?,?,?,0,?,?,? WHERE NOT EXISTS(SELECT 1 FROM rooms WHERE ${own})${guard} RETURNING *`)
      .bind(code,id,JSON.stringify(room),now+duration,friend,friend?crypto.randomUUID():null,id,now,cmd.key,...args).first<Row>()
    if(row){
      if(invited&&profile){
        try{await notify?.(invited.tag,profile.tag,{type:'invite',game:'speed'})}catch{}
      }
      return reply(speedSnapshot(row,room,id,now))
    }
    const previous=await db.prepare('SELECT * FROM rooms WHERE '+own).bind(id,now,cmd.key).first<Row>()
    if(previous){
      if(previous.friendship!==friend)return failure('conflict',409)
      return resumeSpeed(db,previous,JSON.parse(previous.state),cmd,id,profile,now)
    }
    if(friend&&!await db.prepare('SELECT 1 FROM rooms WHERE code=?').bind(code).first())return failure('alreadyInvited',409)
  }
  return failure('unavailable',503)
}

export function resumeSpeed(db:D1Database,row:Row,r:SpeedRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  return speedRequest(db,row,r,{...cmd,op:'read',table:r.table},id,profile,now)
}

// A second request from the same player may have joined first. Only
// acknowledge the exact original table, invitation and pair of players.
export async function recoverSpeedJoin(db:D1Database,row:Row,table:string,cmd:Command,id:string,profile?:Player){
  const now=Date.now()
  const same=await db.prepare(`SELECT * FROM rooms WHERE code=? AND host=? AND guest=? AND expires>?
    AND json_extract(state,'$.table')=?`).bind(row.code,row.host,id,now,table).first<Row>()
  if(!same||same.invitation!==row.invitation||same.friendship!==row.friendship)return null
  const current:SpeedRoom=JSON.parse(same.state)
  if(current.sp!==1||same.invitation&&(!profile||current.invited?.tag!==profile.tag))return null
  return resumeSpeed(db,same,current,cmd,id,profile,now)
}

export async function speedRequest(db:D1Database,row:Row,r:SpeedRoom,cmd:Command,id:string,profile:Player|undefined,now:number):Promise<Response>{
  if(cmd.sp!==1)return failure('update',409)
  const member=row.host===id||row.guest===id
  if(!member&&(cmd.op!=='join'||row.invitation))return failure('denied',403)
  if(cmd.table!==r.table&&(cmd.op!=='join'||cmd.table!==undefined))
    return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  if(!member){
    if(row.guest)return failure('full',409)
    r.guestPlayer=profile
    const joined=await commitRoom(db,row,r,id,now)
    if(joined)return reply(speedSnapshot(joined,r,id,now))
    return await recoverSpeedJoin(db,row,r.table,cmd,id,profile)??failure('full',409)
  }
  if(cmd.op==='cancel'){
    if(row.guest||row.invitation)return failure('conflict',409)
    const gone=await db.prepare(`DELETE FROM rooms WHERE code=? AND host=? AND revision=? AND guest IS NULL
      AND expires>? AND json_extract(state,'$.table')=?`).bind(row.code,id,row.revision,now,r.table).run()
    return gone.meta.changes===1?reply({closed:true}):failure('conflict',409)
  }
  const read=cmd.op==='join'||cmd.op==='read'
  if(!read&&cmd.op!=='speed')return failure('invalid')
  const seat=row.host===id?0:1
  for(let i=0;i<5;i++){
    const advanced=advanceRoom(r,now)
    let vote=false
    if(!read){
      if(!row.guest)return failure('conflict',409)
      if(!validMove(cmd.move))return failure('invalid')
      const result=act(r,seat,cmd.move,now)
      if(result!=='read'&&result!=='write')return failure(result,409)
      if(result==='read'&&!advanced)return reply(speedSnapshot(row,r,id,now))
      vote=cmd.move.type==='again'&&!!row.friendship
    }else if(!advanced)return reply(speedSnapshot(row,r,id,now))
    const updated=await commitRoom(db,row,r,row.guest,now,vote)
    if(updated)return reply(speedSnapshot(updated,r,id,now))
    now=Date.now()
    const next=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?').bind(row.code,now).first<Row>()
    if(!next||next.host!==row.host||next.guest!==row.guest)return failure('conflict',409)
    const latest:SpeedRoom=JSON.parse(next.state)
    if(latest.sp!==1||latest.table!==r.table)return failure('conflict',409)
    if(vote&&row.revision===next.revision)return failure('noRematch',409)
    row=next
    r=latest
  }
  return failure('conflict',409)
}
