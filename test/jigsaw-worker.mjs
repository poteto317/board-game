// Run after a Sites build. All traffic stays in Miniflare, including a
// fake Images endpoint. Never read credentials, a production DB or a hosted URL.
import {Miniflare,Response as WorkerResponse} from 'miniflare'
import sharp from 'sharp'
import {readFile,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

const root=resolve('dist/server'), origin='https://jigsaw.test'
const images=await Promise.all(['reef','garden','train'].map(name=>sharp('public/jigsaw-'+name+'.webp')
  .resize(1024,1024).jpeg({quality:88}).toBuffer()))
let requests=0,redirects=0,redirect=false
const fakeToken='only-a-local-test'
const files=await readdir(root,{recursive:true})
const modules=['index.js',...files.filter(f=>f.endsWith('.js')&&f!=='index.js')].map(file=>({type:'ESModule',path:join(root,file)}))
const mf=new Miniflare({
  modules,modulesRoot:root,
  host:'127.0.0.1',compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
  d1Databases:['DB'],bindings:{OPENAI_API_KEY:fakeToken},
  outboundService:async req=>{
    if(req.url!=='https://api.openai.com/v1/images/generations'){
      redirects++
      return new WorkerResponse('Not allowed',{status:403})
    }
    if(redirect){requests++;return new WorkerResponse(null,{status:307,headers:{Location:'https://example.invalid/other'}})}
    assert.equal(req.headers.get('authorization'),'Bearer '+fakeToken)
    const b=await req.json()
    assert.equal(b.model,'gpt-image-2.6-flare')
    assert.equal(b.n,1)
    const image=images[requests++%images.length]
    return WorkerResponse.json({data:[{b64_json:image.toString('base64')}]})
  }
})
async function post(user,path,body){
  const h={'oai-authenticated-user-id':user.id,'oai-authenticated-user-email':'mock@example.invalid',
    'X-Banbiyori-Player':user.tag,'content-type':'application/json',origin}
  const r=await mf.dispatchFetch(origin+'/api/'+path,{headers:h,method:'POST',body:JSON.stringify(body)})
  assert.ok(r.headers.get('cache-control').includes('no-store'))
  const reply=await r.json()
  return {status:r.status,...reply}
}
const request=(user,payload)=>post(user,'jigsaw',payload)
async function register(){
  const id=randomUUID()
  const idResponse=await mf.dispatchFetch(origin+'/api/player',{headers:{'oai-authenticated-user-id':id,'oai-authenticated-user-email':'mock@example.invalid'}})
  assert.equal(idResponse.status,200)
  const {tag}=await idResponse.json()
  assert.match(tag,/^[A-F0-9]{10}$/)
  const account={id,tag}
  assert.equal((await post(account,'player',{op:'start',name:'みなも'})).status,200)
  return account
}
const create=()=>({op:'make',id:randomUUID(),subject:'reef',style:'book'})
try{
  await mf.ready
  const db=await mf.getD1Database('DB')
  const {entries}=JSON.parse(await readFile('drizzle/meta/_journal.json'))
  for(const {tag} of entries){
    const file=await readFile('drizzle/'+tag+'.sql','utf8')
    for(const sql of file.split('--> statement-breakpoint')){
      if(sql.trim())await db.prepare(sql).run()
    }
  }
  const users=await Promise.all(Array.from({length:6},register))
  const [me,you]=users,one=create()
  const first=await request(me,one)
  if(first.status!==200)console.log('Unexpected status or error',first.status,first.error)
  assert.equal(first.status,200)
  assert.equal(first.jpeg.length,images[0].toString('base64').length)
  assert.ok(Buffer.from(first.jpeg,'base64').equals(images[0]))
  const album=await request({...me},{op:'list'})
  assert.equal(album.left,2);assert.equal(album.pictures[0].id,one.id)
  const open={op:'open',id:one.id}
  assert.ok((await request({...me},open)).jpeg===first.jpeg)
  assert.equal((await request(you,open)).status,404)
  assert.equal((await request(you,{...open,op:'remove'})).status,404)
  assert.equal((await request(me,{...open,op:'remove'})).status,200)
  assert.equal((await request(me,open)).status,404)
  assert.equal((await request(me,one)).status,429)
  assert.equal(requests,1)
  redirect=true
  assert.equal((await request(you,create())).error,'provider')
  assert.equal(redirects,0,'credentials must never be forwarded')
  redirect=false
  for(let i=0;i<7;i++)assert.equal((await request(users[i%4],create())).status,200)
  assert.equal(requests,9)
  const final=await Promise.all(users.slice(-2).map(u=>request(u,create())))
  assert.equal(requests,10)
  assert.equal(final.filter(v=>v.status===200).length,1)
  assert.equal(final.filter(v=>v.status===429).length,1)
  assert.equal((await request(you,{op:'list'})).left,0)
  console.log('PASS built worker with transient D1, offline OpenAI response, account isolation, exact JPEG, deletion, replay protection, 10/10 at last-slot race. JPEG bytes',images.map(v=>v.length))
}finally{await mf.dispose()}
