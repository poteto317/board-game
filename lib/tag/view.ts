import type {Row} from '../roomHttp.ts'
import {pendingOffers,type TagRoom} from './session.ts'

export type TagSnapshot=ReturnType<typeof tagSnapshot>
export function tagSnapshot(row:Row,r:TagRoom,id:string,now:number){
  const seat=r.members.findIndex(p=>p.id===id),me=r.members[seat]
  const {tg,round,table,options,started,match,finished,game}=r
  const roster=r.members.map(({profile,actor,ready},i)=>({name:profile?.name??'ゲスト'+(i+1),actor,ready}))
  const pending=pendingOffers(r,now)
  return {privateRoom:r.privateRoom,waiting:pending.length,
    pending:seat===0?pending.map(o=>({id:o.id,to:o.to,expires:o.expires})):[],tg,round,table,options,started,match,finished,game,roster,seat,
    version:row.revision,serverAt:now,code:row.code,expires:row.expires,paired:roster.length>1,
    inputActive:!!match&&!finished&&match.tick<me.until&&!!(me.input.x||me.input.y),
    settings:me.settings,generation:me.generation,ack:me.ack}
}
