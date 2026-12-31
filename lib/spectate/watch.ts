import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {grantFor,supported} from './policy.ts'
import {publicView,type Broadcast} from './view.ts'

export async function watchRoom(db:D1Database,cmd:Command,now:number){
  const denied=()=>failure('missing',404)
  // A spectator link contains only this independent capability. It cannot
  // reveal the room number, reserve a seat or be used as a player ticket.
  if(typeof cmd.access!=='string'||!/^[a-f0-9]{32}$/.test(cmd.access))return denied()
  const row=await db.prepare('SELECT * FROM rooms WHERE audience_key=? AND expires>?')
    .bind(cmd.access,now).first<Row>()
  if(!row?.audience)return denied()
  const state=JSON.parse(row.state)
  if(!supported(state)||grantFor(row,state).phase!=='on')return denied()
  return reply({round:state.round,view:publicView(row,state,now)} satisfies Broadcast)
}
