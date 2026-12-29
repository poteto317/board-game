import {filmPrefix,remoteFilm} from '../hockey/archive.ts'
import {nameFor,profileHeader,type Entry} from './identity.ts'
import {actorFor,allowedOrigin,privateReply,problem,readCard,readPayload,type Actor} from './access.ts'
import {prerequisite,validEntry} from './records.ts'

const maxRequest=750000
const readLimit=48

async function parse(request:Request){
  if(!request.headers.get('content-type')?.toLowerCase().match(/^application\/json(?:\s*;|$)/))return
  const body=await readPayload(request,true,maxRequest)
  if(!body)return
  const data=JSON.parse(body)
  if(!data||typeof data!=='object'||Array.isArray(data))return
  return data
}

async function readPage(db:D1Database,owner:string,after:string){
  if(typeof after!=='string'||after.length>96)return problem('invalid',400)
  // Lists carry only the presence of a replay. Never load a book of full traces.
  const rows=await db.prepare('SELECT key,CASE WHEN key GLOB ? THEN ? ELSE value END AS value,revision '+
    'FROM player_records WHERE owner=? AND key>? ORDER BY key LIMIT ?')
    .bind(filmPrefix+'*',remoteFilm,owner,after,readLimit+1).all<Entry>()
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
  const saved=entries.map(()=>false)
  const writes:{index:number;statement:D1PreparedStatement}[]=[]
  const items=entries.map((e,index)=>({...e,index,needs:prerequisite(e)}))
  // Insert independent records first, even if a client sends a replay
  // before its score. Keep acknowledgments in the original order.
  items.sort((a,b)=>Number(!!a.needs)-Number(!!b.needs))
  for(const {key,value,revision,index,needs} of items){
    if(needs){
      const score=entries.find(e=>e.key===needs.key)??
        await db.prepare('SELECT value FROM player_records WHERE owner=? AND key=?').bind(owner,needs.key).first<Entry>()
      if(!score?.value||!needs.matches(score.value))continue
      // A competing tab could have inserted another score since validation.
      // Check the actual owner and validated value inside the same batch.
      const statement=db.prepare('INSERT OR IGNORE INTO player_records (owner,key,value,revision) '+
        'SELECT ?,?,?,1 FROM player_records WHERE owner=? AND key=? AND value=?')
        .bind(owner,key,value,owner,needs.key,score.value)
      writes.push({index,statement})
      continue
    }
    const statement=revision===0?
      db.prepare('INSERT OR IGNORE INTO player_records (owner,key,value,revision) VALUES (?,?,?,1)')
        .bind(owner,key,value):
      db.prepare('UPDATE player_records SET value=?,revision=revision+1 WHERE owner=? AND key=? AND revision=?')
        .bind(value,owner,key,revision)
    writes.push({index,statement})
  }
  const responses=writes.length?await db.batch(writes.map(w=>w.statement)):[]
  for(const [i,{index}] of writes.entries()){
    if(responses[i].meta.changes===1){saved[index]=true;continue}
    const e=entries[index]
    const row=await db.prepare('SELECT revision,value FROM player_records WHERE owner=? AND key=?')
      .bind(owner,e.key).first<Entry>()
    saved[index]=!!row&&row.revision===e.revision+1&&row.value===e.value
  }
  return privateReply({saved},saved.every(Boolean)?200:409)
}

async function update(db:D1Database,actor:Actor,request:Request){
  // The tag is only a stale-session guard. Database ownership always
  // comes from the verified request even if the caller sends other IDs.
  if(request.headers.get(profileHeader)!==actor.tag)return problem('changed',403)
  const data=await parse(request)
  const fields=data?.op==='hockeyFilm'?['op','id']:['op','name','after','entries']
  if(!data||Object.keys(data).some(key=>!fields.includes(key)))return problem('invalid',400)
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
  if(data.op==='hockeyFilm'){
    if(typeof data.id!=='string'||!/^[a-f0-9]{32}$/.test(data.id))return problem('invalid',400)
    const row=await db.prepare('SELECT value FROM player_records WHERE owner=? AND key=?')
      .bind(owner,filmPrefix+data.id).first<Entry>()
    return privateReply({value:row?.value??null})
  }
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
      await readPayload(request,false,maxRequest).catch(()=>{})
    }
  }
}
