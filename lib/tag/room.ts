import {duration,failure,reply,type Command,type Row} from '../roomHttp.ts'
import {commitRoom} from '../roomTable.ts'
import type {Player} from '../player/identity.ts'
import {act,addMember,catchUp,createTag,full,pendingOffers,validKey,validMove,type TagRoom} from './session.ts'

import type {Notify} from '../push/types.ts'
import {availableSql,pairArgs} from '../friends/active.ts'
import {addOffer,offer,ping,relation,relationArgs,writeOffer} from './invites.ts'
import {tagSnapshot} from './view.ts'
export {type TagSnapshot} from './view.ts'

export async function newTagRoom(db:D1Database,cmd:Command,id:string,profile:Player|undefined,now:number,invited?:Player,notify?:Notify){
  if(cmd.tg!==1)return failure('update',409)
  if(!validKey(cmd.key))return failure('invalid')
  const r=createTag(id,profile)
  r.key=cmd.key
  const first=invited&&profile&&cmd.friendId?offer(cmd.friendId,invited,now):null
  r.privateRoom=!!first
  if(first)r.offers.push(first)
  const guard=first?' AND '+relation+' AND '+availableSql():''
  const args=first?[...relationArgs(first,profile!),...pairArgs(first.friend,now)]:[]
  // A second attempt after a lost response returns the first room. The
  // random key is scoped to the authorized host and never leaves their tab.
  const own="friendship IN ('tag','tag-no-offers') AND host=? AND expires>? AND json_extract(state,'$.key')=?"
  for(let n=0;n<6;n++){
    const code=String(100000+crypto.getRandomValues(new Uint32Array(1))[0]%900000)
    const row=await db.prepare(`INSERT OR IGNORE INTO rooms (code,host,state,revision,expires,friendship)
      SELECT ?,?,?,0,?,? WHERE NOT EXISTS(SELECT 1 FROM rooms WHERE ${own})${guard} RETURNING *`)
      .bind(code,id,JSON.stringify(r),now+duration,first?'tag':'tag-no-offers',id,now,cmd.key,...args).first<Row>()
    if(row){
      if(first&&profile)await ping(first,profile,notify)
      return reply(tagSnapshot(row,r,id,now))
    }
    const old=await db.prepare('SELECT * FROM rooms WHERE '+own).bind(id,now,cmd.key).first<Row>()
    if(old){
      const existing:TagRoom=JSON.parse(old.state)
      if(existing.privateRoom!==r.privateRoom)return failure('conflict',409)
      return resumeTag(db,old,existing,cmd,id,profile,now)
    }
    if(first&&!await db.prepare('SELECT 1 FROM rooms WHERE code=?').bind(code).first())return failure('alreadyInvited',409)
  }
  return failure('unavailable',503)
}

// Reopening by a room key or an accepted invitation must return the
// same checkpoint as a normal read, including a newly settled result.
export function resumeTag(db:D1Database,row:Row,r:TagRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  return tagRequest(db,row,r,{...cmd,op:'read',code:row.code,table:r.table},id,profile,now)
}

async function close(db:D1Database,row:Row,r:TagRoom,now:number){
  const gone=await db.prepare(`DELETE FROM rooms WHERE code=? AND host=? AND revision=?
    AND expires>? AND json_extract(state,'$.table')=?`).bind(row.code,row.host,row.revision,now,r.table).run()
  return gone.meta.changes===1?reply({closed:true}):failure('conflict',409)
}

export async function tagRequest(db:D1Database,row:Row,r:TagRoom,cmd:Command,id:string,profile:Player|undefined,now:number,notify?:Notify):Promise<Response>{
  if(cmd.tg!==1)return failure('update',409)
  const joining=cmd.op==='join',read=cmd.op==='read'||joining
  if((!joining||cmd.table!==undefined)&&cmd.table!==r.table)return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  if(cmd.op==='tagInvite')return addOffer(db,row,r,cmd,id,profile,now,notify)
  if(!read&&(cmd.op!=='tag'||!validMove(cmd.move)))return failure('invalid')
  for(let n=0;n<6;n++){
    const seat=r.members.findIndex(p=>p.id===id)
    let leaving=false
    if(seat<0){
      if(!joining||r.privateRoom||pendingOffers(r,now).some(o=>o.to.tag===profile?.tag))return failure('denied',403)
      if(r.match||full(r,now))return failure('full',409)
      addMember(r,id,profile)
    }else{
      const previous=r.finished
      catchUp(r,now)
      if(previous)return reply(tagSnapshot(row,r,id,now))
      if(read){
        if(!r.finished)return reply(tagSnapshot(row,r,id,now))
      }else if(!r.finished){
        const move=cmd.move
        if(!validMove(move))return failure('invalid')
        const gen=r.members[seat].generation
        if(move.type==='take'&&move.key===gen)return reply(tagSnapshot(row,r,id,now))
        if(cmd.generation!==gen)return failure('replaced',409)
        // Independent guests can press Ready together. Only changes to the
        // map, clock or this player's own choices invalidate that decision.
        const ownSettings=['ready','actor','options'].includes(move.type)&&cmd.settings===r.members[seat].settings
        if(!ownSettings&&move.type!=='run'&&move.type!=='take'&&row.revision!==cmd.version)return failure('conflict',409)
        const result=act(r,seat,move,now)
        if(result==='conflict')return failure(result,409)
        if(result==='denied')return failure(result,403)
        if(result==='close')return close(db,row,r,now)
        if(result==='read')return reply(tagSnapshot(row,r,id,now))
        leaving=result==='leave'
      }
    }
    const next=leaving?await writeOffer(db,row,r,now):await commitRoom(db,row,r,r.members[1]?.id??null,now)
    if(next)return leaving?reply({closed:true}):reply(tagSnapshot(next,r,id,now))
    // Simultaneous joins and movements race. Reapply only against the
    // original table. A changed owner, generation or option version loses.
    now=Date.now()
    const latest=await db.prepare('SELECT * FROM rooms WHERE code=? AND expires>?').bind(row.code,now).first<Row>()
    if(!latest||latest.host!==row.host)return failure('missing',404)
    const state:TagRoom=JSON.parse(latest.state)
    if(state.tg!==1||state.table!==r.table)return failure('missing',404)
    r=state
    row=latest
  }
  return failure('conflict',409)
}
