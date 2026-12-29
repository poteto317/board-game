import assert from 'node:assert/strict'
import test from 'node:test'
import {newRink,advance,perspective} from '../lib/hockey/sync.ts'

test('オンラインの1入力は1/30秒。サーブ前後で保存しても試合が同じように進む',()=>{
  const uninterrupted=newRink(123)
  let restored=newRink(123)
  for(let i=0;i<1200;i++){
    const x=(i*17)%500
    if(i%5===0)restored=JSON.parse(JSON.stringify(restored))
    for(const r of [restored,uninterrupted])advance(r,[x,670],[x,820])
    if(i===59){
      assert.ok(Math.abs(restored.wait-.4)<1e-8)
      assert.equal(restored.phase,'ready')
    }
    if(i===74){
      assert.equal(restored.phase,'play')
      assert.notEqual(restored.field.puck.vx,0)
    }
    assert.deepEqual(JSON.parse(JSON.stringify(restored)),JSON.parse(JSON.stringify(uninterrupted)))
  }
})

test('2人とも自陣は手前。赤側は位置と速度を180度回し自分を青で表示する',()=>{
  const r=newRink(104)
  r.phase='play'
  for(let i=0;i<5;i++)advance(r,[190,510],[100,700])
  const p=r.field.pads[0]
  assert.ok(Math.abs(Math.hypot(p.x-260,p.y-776)-1600*5/30)<1e-8)
  advance(r,[190,510],[100,700])
  assert.deepEqual(r.field.pads.map(p=>[p.x,p.y]),[[190,510],[420,200]])
  Object.assign(r.field.puck,{x:80,y:550,vx:40,vy:-120})
  const a=perspective(r,0),b=perspective(r,1)
  assert.deepEqual(a.field.puck,{x:80,y:550,vx:40,vy:-120})
  assert.deepEqual(b.field.puck,{x:440,y:350,vx:-40,vy:120})
  assert.deepEqual(b.field.pads.map(p=>[p.x,p.y]),[[100,700],[330,390]])
  assert.deepEqual(r.field.pads.map(p=>[p.x,p.y]),[[190,510],[420,200]])
})

test('同じゴールが青には失点、赤には得点。端末ごとの表示で元の得点は変わらない',()=>{
  const r=newRink(1)
  r.phase='play'
  Object.assign(r.field.puck,{y:918,vy:930})
  advance(r,null,null)
  assert.deepEqual(perspective(r,1).score,[1,0])
  assert.equal(perspective(r,1).scorer,0)
  assert.deepEqual(perspective(r,0).score,[0,1])
  assert.equal(r.scorer,1)
  assert.equal(r.phase,'goal')
})
