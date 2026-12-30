import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {promptFor} from '../lib/jigsaw/art.ts'
import {jigsawApi} from '../lib/jigsaw/api.ts'

const site='https://game.example'
const user={userId:'test-owner',email:'do-not-leak@example.test'}
const other={userId:'test-other'}
const make=()=>({op:'make',id:crypto.randomUUID(),subject:'garden',style:'paint'})
// A decodable 1024px JPEG. A comment distinguishes images without changing their pixels.
const jpeg=await readFile(new URL('./fixtures/jigsaw-gray.jpg',import.meta.url))
const frame=jpeg.indexOf(Buffer.from([255,192]))
const scan=jpeg.indexOf(Buffer.from([255,218]))
const image=(seed=42,width=4)=>{
  const body=Buffer.from(jpeg)
  body[frame+7]=width
  return Buffer.concat([body.subarray(0,2),Buffer.from([255,254,0,3,seed]),body.subarray(2)]).toString('base64')
}
const result=data=>Response.json({data:[{b64_json:data}]})
const list={op:'list'}
const key='fixture-secret'
async function fixture(t){
  const db=storage()
  t.after(()=>db.close())
  for(const person of [user,other]){
    const {owner,tag}=await actorFor(person)
    await db.prepare('INSERT INTO players(owner,tag,name) VALUES(?,?,?)').bind(owner,tag,'こま').run()
  }
  const calls=[]
  async function call(data,{as=user,headers={},secret=key,send,raw,method='POST'}={}){
    const req=new Request(site+'/api/jigsaw',{method,headers:{Origin:site,'content-type':'application/json',
      [profileHeader]:(await actorFor(as))?.tag||'',...headers},body:method==='GET'?undefined:raw??JSON.stringify(data)})
    const reply=await jigsawApi(req,db,as,secret,async(url,init)=>{
      calls.push({url,init})
      return send?send(url,init):result(image(calls.length))
    })
    assert.ok(!req.body||req.bodyUsed)
    assert.match(reply.headers.get('Cache-Control'),/private, no-store/)
    const body=await reply.text()
    assert.doesNotMatch(body,/fixture-secret|do-not-leak|test-owner|test-other|provider-internal|Authorization|api\.openai\.com/i)
    return {status:reply.status,...JSON.parse(body)}
  }
  return {call,calls}
}

function envelope(bytes){
  const body=JSON.stringify({data:[{b64_json:image()}],extra:''})
  return body.replace('""','"'+ 'x'.repeat(bytes-body.length)+'"')
}

test('大きな生成応答でもJPEGだけを保存して再び開ける',async t=>{
  const {call,calls}=await fixture(t)
  for(const bytes of [3648171,8*1024*1024]){
    const input=make()
    const send=()=>new Response(envelope(bytes),{headers:{'Content-Length':String(bytes)}})
    assert.deepEqual(await call(input,{send}),{status:200,jpeg:image()})
    assert.deepEqual(await call({op:'open',id:input.id}),{status:200,jpeg:image()})
  }
  assert.equal(calls.length,2)
})

test('宣言長・分割受信の超過と巨大なエラー応答では保存も再送もしない',async t=>{
  const {call,calls}=await fixture(t)
  const cap=8*1024*1024
  const split=()=>new Response(new ReadableStream({
    start(controller){
      controller.enqueue(new TextEncoder().encode(envelope(cap)))
      controller.enqueue(Uint8Array.of(32))
      controller.close()
    }
  }))
  const oversizedError=()=>new Response(JSON.stringify({
    error:{code:'insufficient_quota'},extra:'x'.repeat(1864000)
  }),{status:400})
  for(const [send,error] of [
    [()=>new Response(envelope(20000),{headers:{'Content-Length':String(cap+1)}}),'bad_image'],
    [split,'bad_image'],[oversizedError,'provider']
  ]){
    assert.deepEqual(await call(make(),{send}),{status:502,error})
  }
  assert.equal(calls.length,3)
  assert.deepEqual((await call(list)).pictures,[])
})

test('本人確認・同一オリジン・許可リストとサーバー設定を確認するまで枠もAPIも使わない',async t=>{
  const {call,calls}=await fixture(t)
  for(const data of [make(),list,{op:'open',id:crypto.randomUUID()},{op:'remove',id:crypto.randomUUID()}]){
    assert.equal((await call(data,{as:null})).status,401)
    assert.equal((await call(data,{as:{userId:'not-registered'}})).status,403)
    assert.equal((await call(data,{headers:{Origin:'https://elsewhere.example'}})).status,403)
    assert.equal((await call(data,{headers:{'Sec-Fetch-Site':'cross-site'}})).status,403)
    assert.equal((await call(data,{headers:{[profileHeader]:(await actorFor(other)).tag}})).status,403)
  }
  for(const bad of [null,0,[],{},'hello',{op:'list',tag:'guest'}, {...make(),subject:'free text'}, {...make(),id:'replay'},
    {...make(),owner:'another'}, {...make(),style:['paper']},{...make(),style:'__proto__'}, {...make(),prompt:'hello'},
    {...make(),image:'data:image/png;base64,AAAA'}, {...make(),n:10},{...make(),url:site},{...make(),model:'another'},
    {op:'open',id:make().id,style:'book'},{op:'remove',id:1},{op:'foo'}]){
    assert.equal((await call(bad)).status,400,JSON.stringify(bad))
  }
  for(const options of [{headers:{'content-type':'text/plain'}},{method:'GET'},{raw:'{'},{raw:' '.repeat(2500)+JSON.stringify(make())}]){
    assert.equal((await call(make(),options)).status,400)
  }
  for(const secret of ['', '  \r\n '])assert.equal((await call(make(),{secret})).error,'unconfigured')
  assert.equal((await call(list)).left,3)
  assert.equal(calls.length,0)
})

test('お題が同じでも確定ごとに1枚生成し、本人だけに再表示。キーがなくても閲覧・削除できる',async t=>{
  const {call,calls}=await fixture(t),first=make(),second=make()
  for(const [index,item] of [first,second].entries()){
    const made=await call(item,{secret:'  '+key+'\r\n'})
    assert.deepEqual(made,{status:200,jpeg:image(index+1)})
    assert.equal(calls.length,index+1)
    const {url,init}=calls[index]
    assert.equal(url,'https://api.openai.com/v1/images/generations')
    assert.equal(init.redirect,'manual')
    assert.equal(init.method,'POST')
    assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+key)
    assert.ok(init.signal instanceof AbortSignal)
    assert.deepEqual(JSON.parse(init.body),{model:'gpt-image-2.6-flare',size:'1024x1024',quality:'medium',n:1,
      output_format:'jpeg',output_compression:88,moderation:'auto',prompt:promptFor(item.subject,item.style)})
  }
  const open={op:'open',id:first.id},remove={...open,op:'remove'}
  const album=await call(list,{as:{...user},secret:''})
  assert.equal(album.enabled,false)
  assert.equal(album.pictures.length,2)
  assert.equal(album.pictures[1].id,first.id)
  assert.equal('jpeg' in album.pictures[0],false)
  assert.equal((await call(open,{as:other})).status,404)
  assert.equal((await call(remove,{as:other})).status,404)
  assert.deepEqual((await call(list,{as:other})).pictures,[])
  assert.equal((await call(open,{as:{...user},secret:''})).jpeg,image(1))
  assert.deepEqual(await call(remove,{secret:''}),{status:200,ok:true})
  assert.equal((await call(open)).status,404)
  assert.equal((await call(first)).status,429)
  assert.equal((await call(list)).left,1)
  assert.equal(calls.length,2)
})

test('応答待ち中、同一操作IDの再送と上限後の生成は外部に送らない',async t=>{
  const {call,calls}=await fixture(t)
  let unblock,entered
  const wait=new Promise(r=>{unblock=r}),started=new Promise(r=>{entered=r})
  const one=make(),pending=call(one,{send:async()=>{entered();await wait;return result(image())}})
  await started
  try{
    assert.equal((await call(list)).busy,true)
    assert.equal((await call(one)).status,429)
    assert.equal((await call(make())).status,429)
    assert.equal(calls.length,1)
  }finally{unblock()}
  assert.equal((await pending).status,200)
  assert.equal((await call(one)).status,429)
  for(let i=0;i<2;i++)assert.equal((await call(make())).status,200)
  assert.equal((await call(make())).status,429)
  assert.equal(calls.length,3)
})

test('寸法が正しくても量子化テーブルやスキャンデータのないJPEGはアルバムに保存しない',async t=>{
  assert.ok(frame>2&&scan>frame)
  const header=Buffer.from([255,216,255,224,0,4,1,2,255,194,0,11,8,4,0,4,0,1,1,17,0,255,218,0,8,1,1,0,0,63,0,42,255,217])
  const noTable=Buffer.concat([jpeg.subarray(0,2),jpeg.subarray(frame)])
  const noScan=Buffer.concat([jpeg.subarray(0,scan+2+jpeg.readUInt16BE(scan+2)),jpeg.subarray(-2)])
  for(const bad of [header,noTable,noScan]){
    const {call,calls}=await fixture(t)
    const made=await call(make(),{send:()=>result(bad.toString('base64'))})
    assert.equal(made.error,'bad_image')
    assert.deepEqual(await call(list),{status:200,enabled:true,left:2,busy:false,pictures:[]})
    assert.equal(calls.length,1)
  }
})

test('JPEGの精度・成分・サンプリング係数の不正を保存前に拒み、送信済みの1回だけを数える',async t=>{
  const invalid=(offset,value)=>{
    const copy=Buffer.from(jpeg)
    copy[frame+offset]=value
    return copy
  }
  // Expand the grayscale frame to three components, reusing the same ID.
  const duplicate=Buffer.concat([jpeg.subarray(0,frame+13),jpeg.subarray(frame+10,frame+13),
    jpeg.subarray(frame+10,frame+13),jpeg.subarray(frame+13)])
  duplicate.writeUInt16BE(17,frame+2)
  duplicate[frame+9]=3
  for(const bad of [invalid(11,0),invalid(11,0x10),invalid(11,0x01),invalid(11,0x51),
    invalid(11,0x15),invalid(4,12),invalid(9,0),duplicate]){
    const {call,calls}=await fixture(t)
    const made=await call(make(),{send:()=>result(bad.toString('base64'))})
    assert.deepEqual({status:made.status,error:made.error},{status:502,error:'bad_image'})
    assert.deepEqual(await call(list),{status:200,enabled:true,left:2,busy:false,pictures:[]})
    assert.equal(calls.length,1)
  }
})

test('空・不正・過大な外部応答を保存しない。再送や内部情報の表示もない',async t=>{
  for(const send of [()=>Response.json(null),()=>Response.json([]),()=>Response.json({}),()=>new Response('not JSON'),
    ()=>result('bad'),()=>result(image(2,3)),()=>result('a'.repeat(1900000)),
    ()=>Response.json({data:[{b64_json:image()},{b64_json:image()}]})]){
    const {call,calls}=await fixture(t)
    assert.equal((await call(make(),{send})).error,'bad_image')
    assert.deepEqual(await call(list),{status:200,enabled:true,left:2,busy:false,pictures:[]})
    assert.equal(calls.length,1)
  }
})

test('外部障害、利用制限、残高切れ、タイムアウトは安全に区別し、送信は1度だけ',async t=>{
  for(const [error,send] of [
    ['credits',()=>Response.json({error:{code:'credit_balance_exhausted'}},{status:429})],
    ['limited',()=>new Response('provider-internal',{status:429})],
    ['unconfigured',()=>new Response(key,{status:401})],
    ['rejected',()=>Response.json({error:{code:'moderation_blocked'}},{status:400})],
    ['provider',()=>new Response('provider-internal',{status:502})],
    ['provider',()=>new Response(null,{status:307,headers:{Location:'https://elsewhere.invalid'}})],
    ['provider',()=>{throw Error('provider-internal')}],
    ['timeout',()=>{throw new DOMException('provider-internal','TimeoutError')}]
  ]){
    const {call,calls}=await fixture(t)
    assert.equal((await call(make(),{send})).error,error)
    assert.deepEqual(await call(list),{status:200,enabled:true,left:2,busy:false,pictures:[]})
    assert.equal(calls.length,1)
  }
})
