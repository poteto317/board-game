import type {Player} from '../player/identity.ts'
import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {relation,relationArgs,writeOffer} from './invites.ts'
import {resumeTag} from './room.ts'
import {addMember,type TagRoom} from './session.ts'
import {tagSnapshot} from './view.ts'

export async function answerOffer(db:D1Database,cmd:Command,id:string,profile:Player,now:number,retries=3):Promise<Response>{
  const row=await db.prepare(`SELECT * FROM rooms WHERE friendship='tag' AND expires>?
    AND EXISTS (SELECT 1 FROM json_each(state,'$.offers') o WHERE json_extract(o.value,'$.id')=?)`)
    .bind(now,cmd.inviteId).first<Row>()
  // Independent answers can arrive in the same poll. Re-read the original
  // offer and its owner after a revision conflict, including on withdrawal.
  const retry=()=>retries>0?answerOffer(db,cmd,id,profile,Date.now(),retries-1):failure('conflict',409)
  if(!row)return failure('inviteGone',404)
  if(cmd.tg!==1)return failure('update',409)
  const r:TagRoom=JSON.parse(row.state)
  const o=r.offers.find(item=>item.id===cmd.inviteId)
  if(!o||(!o.accepted&&o.expires<=now))return failure('inviteGone',404)
  const host=row.host===id,recipient=o.to.tag===profile.tag
  const seated=recipient&&r.members.some(m=>m.id===id)
  if(cmd.op==='openInvite'){
    return host||seated?resumeTag(db,row,r,cmd,id,profile,now):failure('denied',403)
  }
  if(cmd.op==='cancelInvite'?!host:!recipient)return failure('denied',403)
  // Friends can revoke an invitation without joining the room. Actions
  // from the lobby also carry the seat that initiated the request.
  if(cmd.op==='cancelInvite'&&(cmd.code!==undefined||cmd.table!==undefined||cmd.generation!==undefined||cmd.version!==undefined)){
    if(cmd.code!==row.code||cmd.table!==r.table)return failure('conflict',409)
    if(cmd.generation!==r.members[0].generation)return failure('replaced',409)
  }
  if(o.accepted){
    if(cmd.op==='acceptInvite'&&seated)return resumeTag(db,row,r,cmd,id,profile,now)
    return failure('conflict',409)
  }
  if(cmd.op!=='acceptInvite'){
    r.offers=r.offers.filter(item=>item!==o)
    return await writeOffer(db,row,r,now)?reply({closed:true}):retry()
  }
  const from=r.members[0].profile
  if(!from||host||seated||r.match||r.members.length>=4)return failure('conflict',409)
  o.accepted=true
  addMember(r,id,profile)
  const joined=await writeOffer(db,row,r,now,'AND '+relation,relationArgs(o,from))
  return joined?reply(tagSnapshot(joined,r,id,now)):retry()
}
