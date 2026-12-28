import type {Player} from './player/identity.ts'
import {failure,reply,type Command,type Row} from './roomHttp.ts'
import {commitTable} from './roomTable.ts'

type CardRoom={
  table:string;options:{people:number};participants:{id:string}[]
  match?:unknown;votes:number[]
}
type Controller<R>={
  join:(room:R,id:string,profile:Player|undefined,now:number)=>void
  snapshot:(row:Row,room:R,id:string)=>unknown
  apply:(room:R,seat:number,cmd:Command,now:number)=>Response|undefined
}

// All card tables share identity, revisions, waiting-room cancellation
// and rematch authorization. A controller handles just one legal action.
export async function cardRequest<R extends CardRoom>(
  db:D1Database,row:Row,r:R,cmd:Command,id:string,profile:Player|undefined,now:number,
  {join,snapshot,apply}:Controller<R>
){
  if(cmd.table!==undefined&&cmd.table!==r.table)return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  const seat=r.participants.findIndex(p=>p.id===id)
  if(seat<0){
    if(cmd.op!=='join'||row.invitation||cmd.table!==undefined)return failure('denied',403)
    if(r.match||r.participants.length>=r.options.people)return failure('full',409)
    join(r,id,profile,now)
    const updated=await commitTable(db,row,r,now)
    return updated?reply(snapshot(updated,r,id)):failure('conflict',409)
  }
  if(cmd.op==='join'||cmd.op==='read')return reply(snapshot(row,r,id))
  if(cmd.table!==r.table||cmd.version!==row.revision)return failure('conflict',409)
  if(cmd.op==='cancel'&&!r.match&&seat===0&&!row.invitation){
    const result=await db.prepare("DELETE FROM rooms WHERE code=? AND host=? AND revision=? AND json_extract(state,'$.table')=?")
      .bind(row.code,id,row.revision,r.table).run()
    return result.meta.changes===1?reply({closed:true}):failure('conflict',409)
  }
  if(!r.match)return failure('invalid')
  if(cmd.op==='next'&&r.votes.includes(seat))return reply(snapshot(row,r,id))
  const error=apply(r,seat,cmd,now)
  if(error)return error
  const protect=cmd.op==='next'&&!!row.friendship
  const updated=await commitTable(db,row,r,now,protect)
  if(!updated&&protect&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return updated?reply(snapshot(updated,r,id)):failure('conflict',409)
}
