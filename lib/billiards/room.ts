import type {Side} from '../common.ts'
import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {commitRoom} from '../roomTable.ts'
import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {act,newRound,type Round} from './session.ts'

export type BilliardsRoom=Round&{
  bl:1
  table:string
  invited?:Player
  hostPlayer?:Player
  guestPlayer?:Player
}

export function createBilliards(hostPlayer?:Player,invited?:Player):BilliardsRoom{
  return {bl:1,table:newResultId(),hostPlayer,invited,...newRound(1)}
}

export function billiardsSnapshot(row:Row,r:BilliardsRoom,id:string){
  const seat:Side=row.host===id?0:1
  const invitation=row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined
  return {bl:r.bl,table:r.table,code:row.code,version:row.revision,expires:row.expires,
    seat,paired:!!row.guest,invitation,opponent:seat===0?r.guestPlayer:r.hostPlayer,
    game:r.game,board:r.match,last:r.last,tick:false,round:r.round,votes:r.votes,finished:r.finished}
}
export type BilliardsSnapshot=ReturnType<typeof billiardsSnapshot>

export async function billiardsRequest(db:D1Database,row:Row,r:BilliardsRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.bl!==1)return failure('update',409)
  if(cmd.table!==r.table&&(cmd.op!=='join'||cmd.table!==undefined))
    return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  const member=id===row.host||id===row.guest
  if(!member){
    if(row.invitation||cmd.op!=='join')return failure('denied',403)
    if(row.guest)return failure('full',409)
    r.guestPlayer=profile
    const joined=await commitRoom(db,row,r,id,now)
    return joined?reply(billiardsSnapshot(joined,r,id)):failure('conflict',409)
  }
  const seat:Side=row.host===id?0:1
  let next:Round
  if(cmd.op==='read'||cmd.op==='join')next=r
  else{
    if(cmd.version!==row.revision)return failure('conflict',409)
    if(cmd.op==='cancel'&&!row.guest&&!row.invitation){
      const gone=await db.prepare(`DELETE FROM rooms WHERE code=? AND host=? AND guest IS NULL
        AND revision=? AND json_extract(state,'$.table')=?`).bind(row.code,id,row.revision,r.table).run()
      return gone.meta.changes?reply({closed:true}):failure('conflict',409)
    }
    if(!row.guest)return failure('conflict',409)
    const change=act(r,cmd.op,cmd.move,seat,now)
    if(typeof change==='string')return failure(change,change==='turn'?403:change==='conflict'?409:400)
    next=change
  }
  if(next===r)return reply(billiardsSnapshot(row,r,id))
  const changed={...r,...next}
  const privateReplay=cmd.op==='rematch'&&!!row.friendship
  const updated=await commitRoom(db,row,changed,row.guest,now,privateReplay)
  if(updated)return reply(billiardsSnapshot(updated,changed,id))
  if(privateReplay&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return failure('conflict',409)
}
