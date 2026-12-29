import {actorFor,authorize,privateReply,problem,readPayload} from '../player/access.ts'
import {isPlayer,type Player} from '../player/identity.ts'
import {normalizeTag,validId} from './types.ts'
import {addRequest,changeRelation,contacts,withinLimit} from './store.ts'

import {tagCandidates} from '../tag/candidates.ts'
import {validKey} from '../tag/session.ts'
import type {Notify} from '../push/types.ts'

const maxBytes=1024

export async function friendsApi(request:Request,db:D1Database|undefined,user:{userId:string}|null,notify?:Notify){
  try{
    if(!db)return problem('unavailable',503)
    const actor=await authorize(request,db,await actorFor(user))
    if(actor instanceof Response)return actor
    if(request.method!=='POST'||!request.headers.get('content-type')?.toLowerCase().match(/^application\/json(?:\s*;|$)/))return problem('invalid',400)
    const raw=await readPayload(request,true,maxBytes)
    if(!raw)return problem('invalid',400)
    const data=JSON.parse(raw)
    if(!data||typeof data!=='object'||Array.isArray(data))return problem('invalid',400)
    const {op,id}=data
    const {tag}=actor
    if(op==='tagCandidates'){
      if(Object.keys(data).some(k=>k!=='op'&&k!=='table'&&k!=='code')||
        typeof data.code!=='string'||!/^\d{6}$/.test(data.code)||!validKey(data.table))return problem('invalid',400)
      const list=await tagCandidates(db,actor,data.code,data.table,Date.now())
      return list?privateReply({contacts:list}):problem('stale',409)
    }
    if(Object.keys(data).some(k=>k!=='op'&&k!=='tag'&&k!=='id'))return problem('invalid',400)
    if(op==='list')return privateReply({contacts:await contacts(db,tag,Date.now())})
    if(op==='find'||op==='request'){
      const number=normalizeTag(data.tag)
      if(!number)return problem('number',400)
      if(number===tag)return problem('self',400)
      if(!await withinLimit(db,tag,op,op==='find'?30:12))return problem('limited',429)
      const player=await db.prepare('SELECT tag,name FROM players WHERE tag=?').bind(number).first<Player>()
      if(!isPlayer(player))return problem('unknown',404)
      if(op==='find')return privateReply({player})
      if(!await addRequest(db,tag,number))return problem('duplicate',409)
      // The request already committed. Delivery cannot change its result.
      try{await notify?.(number,tag,{type:'request'})}catch{}
      return privateReply({ok:true})
    }
    if(!['accept','decline','remove','withdraw'].includes(op)||!validId(id))return problem('invalid',400)
    if(!await changeRelation(db,tag,id,op))return problem('stale',409)
    return privateReply({ok:true})
  }catch(e){
    return e instanceof SyntaxError?problem('invalid',400):problem('unavailable',503)
  }finally{
    if(request.body&&!request.bodyUsed&&!request.body.locked)await readPayload(request,false,maxBytes).catch(()=>{})
  }
}
