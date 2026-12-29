import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {roomApi} from '../lib/rooms.ts'
import {newResultId} from '../lib/results.ts'
import {rememberRoom,loadRoom,refreshTagSeat,clearGuestSeats} from '../lib/roomResume.ts'
import {duration} from '../lib/roomHttp.ts'

function setup(t){
  const db=storage()
  t.after(()=>db.close())
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const wait=ms=>{now+=ms}
  const send=async(who,op,fields={})=>{
    const token=String(who+1).repeat(48)
    const req=new Request('https://board.example/api/room',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({op,tg:1,token,...fields})})
    const result=await roomApi(req,db)
    const text=await result.text()
    assert.ok(!text.includes(token))
    assert.doesNotMatch(text,/"(host|guest|queue|hostPlayer|guestPlayer|token|owner|friendship|members|offers|inputs)":/)
    return {...JSON.parse(text),http:result.status}
  }
  const create=(key=newResultId())=>send(0,'create',{kind:'tag',key})
  const join=(who,r)=>send(who,'join',{code:r.code})
  const read=(who,r)=>send(who,'read',{code:r.code,table:r.table})
  const apply=(who,r,move,ext={})=>send(who,'tag',{code:r.code,table:r.table,version:r.version,generation:r.generation,move,...ext})
  const update=async(who,r,move)=>apply(who,await read(who,r),move)
  const start=async(n=2)=>{
    const r=await create()
    assert.equal(r.http,200)
    for(let i=1;i<n;i++){
      const p=await join(i,r)
      assert.equal(p.seat,i)
      assert.equal((await apply(i,p,{type:'ready',ready:true})).http,200)
    }
    const live=await update(0,r,{type:'start'})
    assert.equal(live.match.tick,-90)
    return live
  }
  return {db,wait,create,join,read,apply,send,start,update}
}
const ready={type:'ready',ready:true}
const run=(seq,x=1,y=0)=>({type:'run',seq,x,y,dash:true})

test('作成の応答を紛失しても同じ参加券と要求IDなら1部屋だけ',async t=>{
  const {create,send,db}=setup(t),key=newResultId()
  const [a,b]=await Promise.all([create(key),create(key)])
  assert.equal(a.http,200)
  assert.equal(b.table,a.table)
  assert.equal(b.code,a.code)
  assert.equal((await create(key)).table,a.table)
  assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM rooms').first()).n,1)
  assert.notEqual((await send(1,'create',{kind:'tag',key})).table,a.table)
  assert.equal((await send(0,'create',{kind:'tag',tg:undefined,key})).http,409)
  assert.equal((await create('bad')).http,400)
})

test('番号で4席まで。重複参加、参加競合、退出、古い卓と権限を検査',async t=>{
  const {send,create,join,apply,read,update,wait}=setup(t)
  const host=await create()
  assert.equal(host.tg,1)
  assert.match(host.code,/^[1-9]\d{5}$/)
  assert.equal((await send(1,'join',{tg:0,code:host.code})).http,409)
  assert.equal((await apply(0,host,{type:'start'})).http,409)
  const two=await join(1,host)
  assert.equal((await join(1,host)).seat,two.seat)
  assert.equal((await apply(1,two,{type:'start'})).http,403)
  assert.equal((await apply(1,two,{type:'close'})).http,403)
  assert.equal((await apply(1,two,{type:'options',course:'woods',seconds:60})).http,403)
  assert.equal((await read(1,{...host,table:newResultId()})).http,404)
  assert.equal((await apply(1,{...two,table:newResultId()},ready)).http,409)
  assert.equal((await apply(2,two,ready)).http,403)
  assert.equal((await read(2,two)).http,403)
  const results=await Promise.all([2,3,4].map(i=>join(i,host)))
  assert.deepEqual(results.map(v=>v.http).sort(),[200,200,409])
  const full=await read(0,host)
  assert.equal(full.roster.length,4)
  assert.equal((await update(1,host,{type:'leave'})).closed,true)
  assert.equal((await read(1,host)).http,403)
  assert.equal((await read(0,host)).roster.length,3)
  assert.equal((await update(0,host,{type:'close'})).closed,true)
  assert.equal((await read(0,host)).http,404)
  const next=await create()
  wait(duration+1)
  assert.equal((await read(0,next)).http,404)
})

test('自分のキャラまたは全員の設定の変更で準備を取り消す',async t=>{
  const {create,join,update,apply,read}=setup(t),host=await create()
  await join(1,host)
  await join(2,host)
  for(const i of [1,2])assert.equal((await update(i,host,ready)).http,200)
  assert.equal((await update(0,host,{type:'actor',actor:'constructor'})).http,400)
  const c=await update(2,host,{type:'actor',actor:'wolf'})
  assert.equal(c.roster[2].actor,'wolf')
  assert.deepEqual(c.roster.slice(1).map(p=>p.ready),[true,false])
  assert.equal((await update(0,host,{type:'start'})).http,409)
  await update(2,host,ready)
  const options=await update(0,host,{type:'options',course:'woods',seconds:90})
  assert.deepEqual(options.roster.slice(1).map(p=>p.ready),[false,false])
  assert.equal((await apply(0,options,{type:'options',course:'bogus',seconds:0})).http,400)
  assert.equal((await update(0,host,{type:'start'})).http,409)
  for(const i of [1,2])await update(i,host,ready)
  const [a,b]=await Promise.all([0,1].map(i=>read(i,host)))
  const pair=await Promise.all([apply(0,a,{type:'start'}),apply(1,b,{type:'leave'})])
  assert.deepEqual(pair.map(r=>r.http).sort(),[200,409])
  if(pair[0].http===200)assert.equal(pair[0].match.limit,90*30)
})

test('入力の検査、席の再取得、旧タブの操作と同じ入力の再送を検査',async t=>{
  const {apply,start,join,read,wait}=setup(t),host=await start()
  assert.equal((await join(2,host)).http,409)
  assert.equal((await apply(0,host,{type:'close'})).http,409)
  for(const bad of [run(1,300),run(1,null),run(-1),{...run(1),dash:1},{type:'teleport',it:1},null]){
    assert.equal((await apply(0,host,bad)).http,400)
  }
  wait(3000)
  const a=await apply(0,host,run(1))
  assert.equal(a.ack,1)
  assert.equal(a.inputActive,true)
  assert.equal((await read(1,host)).inputActive,false)
  assert.equal(a.match.tick,0)
  const retry=await apply(0,host,run(1,-1))
  assert.equal(retry.ack,1)
  wait(250)
  const b=await read(0,host)
  assert.ok(b.match.runners[0].x>a.match.runners[0].x)
  const key=newResultId(),claim={type:'take',key}
  const next=await apply(0,b,claim)
  assert.equal(next.generation,key)
  assert.equal(next.ack,0)
  assert.equal((await apply(0,b,claim)).generation,key)
  assert.equal((await apply(0,b,run(2))).error,'replaced')
  assert.equal((await apply(0,next,run(1))).http,200)
  assert.equal((await apply(0,b,{type:'take',key:newResultId()})).error,'replaced')
  wait(1000)
  const off=await read(0,host)
  assert.equal(off.match.runners[0].speed,0)
  assert.equal(off.inputActive,false)
  wait(500)
  assert.equal((await read(0,host)).match.runners[0].x,off.match.runners[0].x)
})

test('同時に4人が動き、全員切断後の再取得でも同じ最後の鬼と決着IDになる',async t=>{
  const {start,wait,apply,read}=setup(t)
  const host=await start(4)
  const seats=[0,1,2,3]
  const views=await Promise.all(seats.map(i=>read(i,host)))
  wait(3000)
  for(let seq=1;seq<=4;seq++){
    const all=await Promise.all(views.map((r,i)=>apply(i,r,run(seq,i===0||i===3?1:-1))))
    assert.deepEqual(all.map(v=>v.ack),seats.map(()=>seq))
    wait(150)
  }
  wait(62000)
  const last=await Promise.all(seats.map(i=>read(i,host)))
  for(const s of last){
    assert.equal(s.match.tick,60*30)
    assert.equal(s.match.it,host.match.it)
    assert.ok(s.game.outcome)
    assert.deepEqual(s.match,last[0].match)
    assert.deepEqual(s.finished,last[0].finished)
    assert.equal(s.finished.at,1800000063000)
  }
  assert.equal(new Set(last.map(s=>s.seat)).size,4)
  assert.equal(last.filter(s=>s.seat===s.match.it).length,1)
  assert.deepEqual((await apply(0,host,run(5))).finished,last[0].finished)
})

test('同時の準備は他の席に影響せず、マップ変更をまたいだ遅延準備だけを拒否',async t=>{
  const {create,join,apply,update,read}=setup(t)
  const r=await create()
  const users=[1,2,3]
  for(const i of users)await join(i,r)
  const seats=await Promise.all(users.map(i=>read(i,r)))
  const all=await Promise.all(seats.map((s,i)=>apply(i+1,s,ready,{settings:s.settings})))
  assert.ok(all.every(a=>a.http===200))
  const waiting=await read(0,r)
  assert.deepEqual(waiting.roster.slice(1).map(p=>p.ready),[true,true,true])
  await update(0,r,{type:'options',course:'woods',seconds:30})
  assert.equal((await apply(1,seats[0],ready,{settings:seats[0].settings})).http,409)
})

test('部屋の期限が延びたら同じ席だけ復帰可能にし、別の部屋や別の参加券を変更しない',async t=>{
  const {create,join,wait,update,read}=setup(t)
  t.after(clearGuestSeats)
  const first=await create(),token='1'.repeat(48)
  assert.ok(rememberRoom({...first,token}))
  wait(3600000)
  await join(1,first)
  await update(1,first,ready)
  const live=await update(0,first,{type:'start'})
  assert.equal(live.expires-first.expires,3600000)
  for(const bad of [{token:'2'.repeat(48)},{code:'000000'},{table:'a'.repeat(32)}]){
    refreshTagSeat({...live,token,...bad})
    assert.equal(loadRoom().resume.expires,first.expires)
  }
  refreshTagSeat({...live,token})
  refreshTagSeat({...first,token})
  wait(duration-50*60000)
  assert.equal(loadRoom().resume?.expires,live.expires)
  const result=await read(0,live)
  assert.ok(result.finished)
  rememberRoom({...result,token})
  assert.equal(loadRoom().resume,null)
  refreshTagSeat({...live,token})
  assert.equal(loadRoom().resume,null)
})

test('作成応答の再取得も既存の卓を現在時刻まで進めてから返す',async t=>{
  const {create,join,update,wait,read}=setup(t)
  const key=newResultId(),first=await create(key)
  await join(1,first)
  await update(1,first,ready)
  const start=await update(0,first,{type:'start'})
  wait(4500)
  const resumed=await create(key)
  assert.equal(resumed.table,start.table)
  assert.equal(resumed.match.tick,45)
  wait(60000)
  const final=await create(key)
  assert.ok(final.finished)
  assert.deepEqual(final.finished,(await read(1,first)).finished)
})
