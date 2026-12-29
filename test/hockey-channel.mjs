import test from 'node:test'
import assert from 'node:assert/strict'
import {channel} from '../app/hockey/channel.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {filmPrefix,parseFilm} from '../lib/hockey/archive.ts'
import {hockeyPrefix} from '../lib/hockey/records.ts'
import {recording} from './hockey-film-fixture.mjs'

openBook({tag:'0000000001',name:'テスト'},[])
test.after(()=>activeBook().close())

for(const delay of [4500,12000,13500,60000])test('lost final reply and '+delay+' ms film, score is independent of download',async t=>{
  const {data}=recording({extra:72})
  assert.ok(data.length>100000)
  const live={code:'123456',table:'c'.repeat(32),expires:Date.now()+60000,seat:0,
    round:1,run:1,paired:true,token:'',status:'playing',game:{kind:'hockey'},votes:[],hk:1}
  const finished={id:delay.toString(16).padStart(32,'e'),at:2000}
  const end={...live,status:'over',finished,rink:{score:[5,3]},game:{kind:'hockey',outcome:{winner:0}}}
  const requests=[],saved=[],updates=[]
  t.mock.timers.enable({apis:['setTimeout']})
  const advance=async ms=>{
    t.mock.timers.tick(ms)
    await new Promise(resolve=>setImmediate(resolve))
  }
  globalThis.window=Object.assign(new EventTarget(),{setTimeout})
  globalThis.document=new EventTarget()
  t.after(()=>{
    delete globalThis.window
    delete globalThis.document
  })
  t.mock.method(globalThis,'fetch',async(url,{body,signal})=>{
    const cmd=JSON.parse(body)
    if(url==='/api/player'){
      saved.push(...cmd.entries.map(e=>e.key))
      return Response.json({saved:cmd.entries.map(()=>true)})
    }
    requests.push(cmd)
    if(cmd.known===finished.id)return Response.json(end)
    if(cmd.summary===true)return Response.json({...end,filmDeferred:true})
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(resolve,delay)
      signal.addEventListener('abort',()=>{clearTimeout(timer);reject(signal.reason)},{once:true})
    })
    // A delayed reply from another round must never be attached to this row.
    return Response.json({...end,round:delay===13500?2:1,film:data})
  })
  const owner=activeBook()
  const link=channel(live,{receive:()=>true,packet:()=>({start:0,samples:[]})},
    {publish:s=>updates.push(s),receive:()=>{},home:()=>assert.fail('unexpected exit')})
  try{
    await advance(0)
    await advance(3600)
    assert.equal(updates.at(-1).connection,'retrying')
    await advance(300)
    assert.deepEqual(requests.map(c=>c.op),['rink','read'])
    if(delay>11500){
      await advance(11500)
      await advance(900)
      assert.equal(requests[2].summary,true)
      assert.equal(updates.at(-1).room.status,'over')
      assert.equal(updates.at(-1).fetchingFilm,true)
      assert.ok(saved.includes(hockeyPrefix+finished.id))
      assert.ok(!saved.includes(filmPrefix+finished.id))
    }else await advance(delay)
    assert.equal(updates.at(-1).connection,'connected')
    assert.equal(updates.at(-1).saved,finished.id)
    await advance(1200)
    assert.equal(requests.at(-1).known,finished.id)
    if(delay>11500)await advance(Math.min(delay,45000))
    assert.ok(!updates.at(-1).fetchingFilm)
    if(delay>12000){
      assert.equal(owner.read(filmPrefix+finished.id),null)
      assert.ok(owner.read(hockeyPrefix+finished.id))
      return
    }
    for(const prefix of [hockeyPrefix,filmPrefix]){
      assert.deepEqual(saved.filter(key=>key.startsWith(prefix)),[prefix+finished.id])
    }
    assert.deepEqual(parseFilm(owner.read(filmPrefix+finished.id)).frames.at(-1).score,[5,3])
  }finally{
    link.dispose()
  }
})

test('a reopened finished room retrieves its deferred film once, including after a reconnect',async t=>{
  const finished={id:'b'.repeat(32),at:1000}
  const end={code:'123456',table:'c'.repeat(32),expires:Date.now()+60000,seat:1,round:2,run:1,
    paired:true,token:'',status:'over',finished,rink:{score:[5,3]},game:{kind:'hockey',outcome:{winner:0}},votes:[],hk:1}
  const requests=[],data=recording().data
  const owner=activeBook()
  globalThis.window=Object.assign(new EventTarget(),{setTimeout})
  globalThis.document=new EventTarget()
  t.after(()=>{delete globalThis.window;delete globalThis.document})
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    const cmd=JSON.parse(body)
    if(url==='/api/player')return Response.json({saved:cmd.entries.map(()=>true)})
    if(cmd.known===finished.id)return Response.json(end)
    requests.push(cmd)
    return Response.json({...end,film:data})
  })
  for(const reconnect of [false,true]){
    const updates=[]
    const link=channel({...end,filmDeferred:true},{receive:()=>true},
      {publish:s=>updates.push(s),receive:()=>{},home:()=>assert.fail()})
    try{
      assert.equal(!!updates[0].fetchingFilm,!reconnect)
      await new Promise(resolve=>setImmediate(resolve))
      assert.equal(requests.length,1)
      assert.equal(requests[0].op,'read')
      assert.deepEqual(parseFilm(owner.read(filmPrefix+finished.id)).frames.at(-1).score,[3,5])
      assert.ok(!updates.at(-1).fetchingFilm)
    }finally{link.dispose()}
  }
})
