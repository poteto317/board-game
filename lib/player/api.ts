import {nameFor,profileHeader,type Entry} from './identity.ts'
import {actorFor,allowedOrigin,privateReply,problem,readCard,type Actor} from './access.ts'
import {validEntry} from './records.ts'

const maxRequest=750000
const readLimit=48

async function readPayload(request:Request,keep:boolean){
  if(!request.body)return
  if(Number(request.headers.get('content-length'))>maxRequest){
    await request.body.cancel()
    return
  }
  const reader=request.body.getReader(),decode=keep?new TextDecoder():null
  let size=0,body=''
  for(;;){
    const chunk=await reader.read()
    if(chunk.done)break
    size+=chunk.value.length
    if(size>maxRequest){await reader.cancel();return}
    if(decode)body+=decode.decode(chunk.value,{stream:true})
  }
  if(decode)return body+decode.decode()
}

async function parse(request:Request){
  if(!request.headers.get('content-type')?.toLowerCase().match(/^application\/json(?:\s*;|$)/))return
  const body=await readPayload(request,true)
  if(!body)return
  const data=JSON.parse(body)
  if(!data||typeof data!=='object'||Array.isArray(data))return
  return data
}

async function readPage(db:D1Database,owner:string,after:string){
  if(typeof after!=='string'||after.length>96)return problem('invalid',400)
  const rows=await db.prepare('SELECT key,value,revision FROM player_records WHERE owner=? AND key>? ORDER BY key LIMIT ?')
    .bind(owner,after,readLimit+1).all<Entry>()
  const entries:Entry[]=[]
  let size=0
  for(const row of rows.results){
    if(size>450000||entries.length===readLimit)break
    entries.push(row)
    size+=row.value?.length??0
  }
  return privateReply({entries,next:entries.length===rows.results.length?null:entries[entries.length-1].key})
}

// Each key has a different version. A stale tab may neither roll back a
// newer save nor recreate a deleted game. Retrying an acknowledged write
// after a lost response is idempotent.
async function save(db:D1Database,owner:string,entries:Entry[]){
  if(!Array.isArray(entries)||entries.length<1||entries.length>12||!entries.every(validEntry)||
    new Set(entries.map(e=>e.key)).size!==entries.length)return problem('invalid',400)
  const writes=entries.map(({key,value,revision})=>revision===0?
    db.prepare('INSERT OR IGNORE INTO player_records (owner,key,value,revision) VALUES (?,?,?,1)')
      .bind(owner,key,value):
    db.prepare('UPDATE player_records SET value=?,revision=revision+1 WHERE owner=? AND key=? AND revision=?')
      .bind(value,owner,key,revision))
  const responses=await db.batch(writes)
  const saved=responses.map(r=>r.meta.changes===1)
  for(const [i,updated] of saved.entries()){
    if(updated)continue
    const e=entries[i]
    const row=await db.prepare('SELECT revision,value FROM player_records WHERE owner=? AND key=?')
      .bind(owner,e.key).first<Entry>()
    saved[i]=!!row&&row.revision===e.revision+1&&row.value===e.value
  }
  return privateReply({saved},saved.every(Boolean)?200:409)
}

async function update(db:D1Database,actor:Actor,request:Request){
  // The tag is only a stale-session guard. Database ownership always
  // comes from the verified request even if the caller sends other IDs.
  if(request.headers.get(profileHeader)!==actor.tag)return problem('changed',403)
  const data=await parse(request)
  if(!data||Object.keys(data).some(key=>!['op','name','after','entries'].includes(key)))return problem('invalid',400)
  const {owner,tag}=actor
  if(data.op==='start'||data.op==='rename'){
    const name=nameFor(data.name)
    if(!name)return problem('name',400)
    const updated=data.op==='start'?
      await db.prepare('INSERT OR IGNORE INTO players (owner,tag,name) VALUES (?,?,?)').bind(owner,tag,name).run():
      await db.prepare('UPDATE players SET name=? WHERE owner=?').bind(name,owner).run()
    if(!updated.meta.changes)return problem('changed',409)
    return privateReply({tag,profile:{tag,name}})
  }
  if(!await readCard(db,actor))return problem('no_profile',403)
  if(data.op==='load')return readPage(db,owner,data.after??'')
  if(data.op==='save')return save(db,owner,data.entries)
  return problem('invalid',400)
}

export async function playerApi(request:Request,db:D1Database|undefined,user:{userId:string}|null){
  try{
    if(!db)return problem('unavailable',503)
    if(!allowedOrigin(request))return problem('origin',403)
    const actor=await actorFor(user)
    if(!actor)return problem('signed_out',401)
    if(request.method==='GET'){
      const profile=await readCard(db,actor)
      return privateReply({tag:actor.tag,profile})
    }
    if(request.method==='POST')return await update(db,actor,request)
    return problem('method',405)
  }catch(e){
    if(e instanceof SyntaxError)return problem('invalid',400)
    return problem('unavailable',503)
  }finally{
    // Even when the session is stale, finish the incoming POST before
    // reusing the Worker connection. Never decode or apply rejected data.
    if(request.body&&!request.bodyUsed&&!request.body.locked){
      await readPayload(request,false).catch(()=>{})
    }
  }
}
