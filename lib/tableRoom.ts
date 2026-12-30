import type {Side} from './common.ts'
import type {Player} from './player/identity.ts'
import type {Finish} from './results.ts'
import {commitRoom} from './roomTable.ts'
import {failure,reply,type Command,type Row} from './roomHttp.ts'

export type Seats={table:string;invited?:Player;hostPlayer?:Player;guestPlayer?:Player}
type Table=Seats&{round:number;votes:Side[];finished?:Finish}
// Returns the changed fields, or the very same object when nothing changed.
export type TableAct<R>=(r:R,op:string,move:unknown,seat:Side,now:number)=>Partial<R>|'conflict'|'turn'|'invalid'

/** The fields every two-seat table sends, whatever is played on it. */
export function tableSeat(row:Row,r:Table,id:string){
  const seat:Side=row.host===id?0:1
  const invitation=row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined
  return {table:r.table,code:row.code,version:row.revision,expires:row.expires,
    seat,paired:!!row.guest,invitation,opponent:seat===0?r.guestPlayer:r.hostPlayer,
    round:r.round,votes:r.votes,finished:r.finished}
}

export async function tableRequest<R extends Table>(db:D1Database,row:Row,r:R,cmd:Command,id:string,
  profile:Player|undefined,now:number,act:TableAct<R>,snapshot:(row:Row,r:R,id:string)=>unknown){
  if(cmd.table!==r.table&&(cmd.op!=='join'||cmd.table!==undefined))
    return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  const member=id===row.host||id===row.guest
  if(!member){
    if(row.invitation||cmd.op!=='join')return failure('denied',403)
    if(row.guest)return failure('full',409)
    r.guestPlayer=profile
    const joined=await commitRoom(db,row,r,id,now)
    return joined?reply(snapshot(joined,r,id)):failure('conflict',409)
  }
  const seat:Side=row.host===id?0:1
  let next:Partial<R>=r
  if(cmd.op!=='read'&&cmd.op!=='join'){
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
  if(next===r)return reply(snapshot(row,r,id))
  const changed={...r,...next}
  const privateReplay=cmd.op==='rematch'&&!!row.friendship
  const updated=await commitRoom(db,row,changed,row.guest,now,privateReplay)
  if(updated)return reply(snapshot(updated,changed,id))
  if(privateReplay&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return failure('conflict',409)
}
