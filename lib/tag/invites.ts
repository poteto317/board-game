import {availableSql,pairArgs} from '../friends/active.ts'
import {friend,withinLimit} from '../friends/store.ts'
import {validId} from '../friends/types.ts'
import type {Player} from '../player/identity.ts'
import type {Notify} from '../push/types.ts'
import {duration,failure,reply,type Command,type Row} from '../roomHttp.ts'
import {full,type Offer,type TagRoom} from './session.ts'
import {tagSnapshot} from './view.ts'

export function offer(friend:string,to:Player,now:number):Offer{
  return {id:crypto.randomUUID(),friend,to,expires:now+10*60*1000,accepted:false}
}

export const relation='EXISTS (SELECT 1 FROM friendships WHERE id=? AND accepted=1 AND a=? AND b=?)'
export function relationArgs(o:Offer,from:Player){
  return [o.friend,...[from.tag,o.to.tag].sort()]
}
export async function ping(o:Offer,from:Player,notify?:Notify){
  try{await notify?.(o.to.tag,from.tag,{type:'invite',game:'tag'})}catch{}
}

export async function writeOffer(db:D1Database,row:Row,r:TagRoom,now:number,guard='',args:(string|number)[]=[]){
  return db.prepare(`UPDATE rooms SET state=?,guest=?,revision=revision+1,expires=?,friendship=?
    WHERE code=? AND host=? AND revision=? AND expires>? AND friendship IN ('tag','tag-no-offers')
    AND json_extract(state,'$.table')=? ${guard} RETURNING *`)
    .bind(JSON.stringify(r),r.members[1]?.id??null,now+duration,r.offers.length?'tag':'tag-no-offers',
      row.code,row.host,row.revision,now,r.table,...args).first<Row>()
}

export async function addOffer(db:D1Database,row:Row,r:TagRoom,cmd:Command,id:string,profile:Player|undefined,now:number,notify?:Notify){
  if(row.host!==id||!profile||!validId(cmd.friendId))return failure('denied',403)
  if(r.members[0].generation!==cmd.generation)return failure('replaced',409)
  if(r.match||row.revision!==cmd.version)return failure('conflict',409)
  if(!await withinLimit(db,profile.tag,'invite',16))return failure('limited',429)
  r.offers=r.offers.filter(o=>o.accepted||o.expires>now)
  if(full(r,now))return failure('full',409)
  const target=await friend(db,cmd.friendId,profile.tag)
  if(!target)return failure('notFriends',403)
  if(r.members.some(m=>m.profile?.tag===target.tag))return failure('alreadyInvited',409)
  const o=offer(cmd.friendId,target,now)
  r.offers.push(o)
  const saved=await writeOffer(db,row,r,now,'AND '+relation+' AND '+availableSql(),
    [...relationArgs(o,profile),...pairArgs(o.friend,now)])
  if(!saved)return failure('alreadyInvited',409)
  await ping(o,profile,notify)
  return reply(tagSnapshot(saved,r,id,now))
}
