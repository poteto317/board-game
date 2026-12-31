// Run after the public build. Only local Worker code and a transient D1 database.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFile,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {Miniflare} from 'miniflare'
import {initial} from '../lib/game.ts'

const root=resolve('dist/server'),origin='https://spectator.test'
const files=await readdir(root,{recursive:true})
const modules=['index.js',...files.filter(f=>f.endsWith('.js')&&f!=='index.js')]
  .map(file=>({type:'ESModule',path:join(root,file)}))
const worker=new Miniflare({
  modules,modulesRoot:root,host:'127.0.0.1',compatibilityDate:'2026-05-15',
  compatibilityFlags:['nodejs_compat'],d1Databases:['DB'],outboundService:()=>{throw Error('External request')}
})

async function send(token,op,fields={},status=200){
  const res=await worker.dispatchFetch(origin+'/api/room',{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify({token,op,...fields})})
  assert.equal(res.status,status,op)
  assert.match(res.headers.get('cache-control'),/no-store/)
  return res.json()
}
const host='1'.repeat(48),guest='2'.repeat(48)
const id=createHash('sha256').update(host).digest('hex')
const code='123456',expires=Date.now()+3600000
const state=JSON.stringify({game:initial('reversi'),hostSide:0,rematch:[],round:1})

try{
  await worker.ready
  const db=await worker.getD1Database('DB')
  const {entries}=JSON.parse(await readFile('drizzle/meta/_journal.json','utf8'))
  for(const {tag} of entries){
    if(tag==='0006_room_audience'){
      await db.prepare('INSERT INTO rooms(code,host,state,revision,expires) VALUES (?,?,?,1,?)')
        .bind(code,id,state,expires).run()
    }
    const file=await readFile('drizzle/'+tag+'.sql','utf8')
    for(const sql of file.split('--> statement-breakpoint'))if(sql.trim())await db.prepare(sql).run()
  }
  const read=()=>db.prepare('SELECT * FROM rooms WHERE code=?').bind(code).first()
  const original=await read()
  assert.equal(original.state,state)
  assert.equal(original.audience,null)
  assert.equal(original.audience_key,null)
  const settings=(who,decision,s)=>send(who,'audience',{code,decision,round:s?.round,stamp:s?.stamp,room:s?.room})
  const off=await settings(host)
  assert.equal(off.phase,'off')
  const game=await send(guest,'join',{code})
  assert.ok(game.paired)
  const after=await read()
  const pending=await settings(host,'enable',await settings(host))
  assert.equal(pending.phase,'pending')
  const denied=await send(undefined,'watch',{code},404)
  assert.equal((await settings(guest,'allow',pending)).access,undefined)
  const on=await settings(host)
  assert.equal(on.phase,'on')
  assert.match(on.access,/^[a-f0-9]{32}$/)
  const watch=(access,status)=>send(undefined,'watch',{access},status)
  const broadcast=await watch(on.access)
  assert.deepEqual(Object.keys(broadcast).sort(),['round','view'])
  assert.deepEqual(broadcast.view.board.cells,game.game.cells)
  assert.deepEqual(await send(undefined,'watch',{code},404),denied)
  const final=await settings(host,'disable',on)
  assert.equal(final.phase,'off')
  assert.deepEqual(await watch(on.access,404),denied)
  const saved=await read()
  for(const field of ['guest','host','expires','revision','state'])assert.equal(saved[field],after[field])
  assert.equal(saved.audience_key,null)
  console.log('spectator Worker: migrated a live legacy room and verified consent, privacy and revocation in D1')
}finally{await worker.dispose()}
