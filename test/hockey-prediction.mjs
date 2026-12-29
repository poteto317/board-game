import test from 'node:test'
import assert from 'node:assert/strict'
import {Controls} from '../lib/hockey/controls.ts'
import {newRink,advance} from '../lib/hockey/sync.ts'
import {Prediction,sample} from '../lib/hockey/prediction.ts'

function start(seat=0){
  const rink=newRink(567)
  rink.phase='play'
  return {hk:1,code:'123456',table:'c'.repeat(32),round:1,seat,version:5,run:1,status:'playing',
    paired:true,ready:[],votes:[],game:{kind:'hockey'},frame:0,elapsed:0,ack:0,rink}
}

test('赤側の操作は即座に自陣だけを動かす。受理済みの操作も確定までは再計算する',()=>{
  const r=start(1),p=new Prediction(r)
  for(let i=0;i<6;i++)p.tick([70,800])
  assert.equal(p.view.field.pads[0].x,70)
  assert.equal(p.view.field.pads[1].x,260)
  assert.equal(r.rink.field.pads[1].x,260)
  const sent=p.packet()
  p.tick([90,765])
  const retry=p.packet()
  assert.equal(retry.start,sent.start)
  assert.deepEqual(retry.samples.slice(0,6),sent.samples)
  const rink=structuredClone(r.rink)
  for(let i=0;i<4;i++)advance(rink,[90,800],[70,800])
  const confirmed={...r,rink,version:7,frame:4,ack:6,elapsed:9}
  assert.ok(p.receive(confirmed))
  assert.deepEqual(p.packet(),{start:6,samples:[[90,765]]})
  assert.deepEqual(p.view.field.pads.map(a=>a.x),[90,430])
  assert.equal(p.receive({...r,version:6}),false)
  assert.equal(p.receive({...confirmed,table:'d'.repeat(32),version:10}),false)
  assert.equal(p.receive({...confirmed,seat:0,version:11}),false)
  assert.equal(p.position,7)
  const paused={...confirmed,run:2,version:12,status:'paused',ack:4}
  assert.ok(p.receive(paused))
  p.tick([30,700])
  assert.deepEqual(p.packet(),{start:4,samples:[]})
  assert.equal(p.position,4)
})

test('先読みの5点目は結果や点数にならない。確定通知では相手側から見て失点',()=>{
  const r=start(1)
  r.rink.score=[4,0]
  Object.assign(r.rink.field.puck,{y:-18,vy:-900})
  const p=new Prediction(r)
  p.tick(null)
  assert.deepEqual(p.view.score,[0,4])
  assert.notEqual(p.view.phase,'over')
  assert.equal(r.rink.phase,'play')
  const rink=structuredClone(r.rink)
  advance(rink,null,null)
  p.receive({...r,rink,status:'over',frame:1,ack:1,version:6})
  assert.deepEqual(p.view.score,[0,5])
  assert.equal(p.view.phase,'over')
})

test('自陣に収めて端数を丸め、遅延時も60入力で止めて2,048バイト以内で再送する',()=>{
  assert.equal(sample(null),null)
  assert.deepEqual(sample({x:23.4,y:750.89}),[23,751])
  assert.deepEqual(sample({x:-30,y:364}),[0,450])
  assert.equal(sample({x:NaN,y:456}),null)
  const r=start(),p=new Prediction(r)
  for(let i=0;i<150;i++)p.tick(sample({x:722,y:1500}))
  const packet=p.packet()
  assert.equal(packet.samples.length,60)
  assert.deepEqual(packet.samples[59],[520,900])
  assert.equal(p.position,60)
  const body={op:'rink',table:r.table,hk:1,pk:1,mj:1,df:1,code:r.code,token:'a'.repeat(48),
    move:{type:'play',round:1,run:1,...packet}}
  assert.ok(Buffer.byteLength(JSON.stringify(body))<=2048)
  p.receive({...r,version:8,frame:30,ack:35,elapsed:32})
  assert.equal(p.packet().samples.length,25)
})

test('横向きの1入力は自分の矢印8刻み分。解除後の移動はなし',()=>{
  const c=new Controls('online'),f=start().rink.field
  c.key('ArrowRight',true)
  assert.deepEqual(sample(c.targets(f,true,8)[0]),[260,745])
  assert.equal(c.targets(f,true,8)[1],null)
  c.clear()
  assert.deepEqual(c.targets(f,true,8),[null,null])
  assert.equal(c.start(2,{x:55,y:40},'touch',0),false)
})

test('片側だけ描画が遅れたときは経過時間に追いつき、大きく遅れたら停止する',()=>{
  const p=new Prediction(start())
  for(let i=0;i<9;i++)p.tick(null)
  assert.ok(p.receive({...start(),version:6,elapsed:36}))
  // One second passed, only the usual 100 ms made it into the local clock.
  assert.equal(p.align(12,200),39)
  assert.equal(p.align(42,40),42)
  assert.ok(p.receive({...start(),version:7,elapsed:75}))
  assert.equal(p.align(14,100),null)
  // A full queue means we have inputs but the peer has not yet caught up.
  while(!p.full)p.tick(null)
  assert.ok(p.receive({...start(),version:8,elapsed:145}))
  assert.equal(p.align(60,250),60)
  assert.ok(p.receive({...start(),version:9,elapsed:-30,run:2}))
  assert.equal(p.align(120,200,true),-27)
})
