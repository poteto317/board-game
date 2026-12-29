import {contacts} from '../friends/store.ts'
import type {Actor} from '../player/access.ts'
import type {TagRoom} from './session.ts'

// A friend may already be present by code. Filter on the server so the
// public roster never has to reveal participant tags or friendship IDs.
export async function tagCandidates(db:D1Database,owner:Actor,code:string,table:string,now:number){
  const row=await db.prepare('SELECT state FROM rooms WHERE code=? AND host=? AND expires>?')
    .bind(code,'member:'+owner.owner,now).first<{state:string}>()
  if(!row)return
  const room:TagRoom=JSON.parse(row.state)
  if(room.tg!==1||room.table!==table||room.match)return
  const seated=new Set(room.members.map(p=>p.profile?.tag))
  const items=await contacts(db,owner.tag,now)
  return items.filter(c=>c.status==='friend'&&!c.invite&&!seated.has(c.player.tag))
}
