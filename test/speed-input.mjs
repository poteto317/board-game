import test from 'node:test'
import assert from 'node:assert/strict'
import {place} from '../lib/speed/match.ts'
import {pick,target,shortcut} from '../app/speed/input.ts'
import {position,play} from './speed-fixture.mjs'

test('片方しか置けない場合も台を選ぶまで動かない。両方有効なら狙った台だけ変える',()=>{
  const m=position([5,13],[8])
  const before=structuredClone(m),p=pick(m,0,0)
  assert.deepEqual(m,before)
  assert.equal(p.pile,undefined)
  assert.equal(place(m,0,target(p,1),0),'number')
  assert.deepEqual(m,before)
  assert.equal(pick(m,0,2),null)
  assert.equal(pick(m,0,-1),null)
  assert.equal(pick(m,0,4),null)
  for(const pile of [0,1]){
    const both=position([5],[20],[0,8])
    assert.equal(place(both,0,target(pick(both,0,0),pile),500),null)
    assert.deepEqual(both.piles,pile?[0,5]:[5,8])
    assert.equal(pick(both,1,0),null)
  }
})

test('選択から離すまでに変わった台は選び直す。もう一方への操作は通る',()=>{
  const m=position([9,5],[4,24],[0,12])
  const p=pick(m,0,0)
  assert.equal(place(m,1,play(m,1,0,0),10),null)
  assert.equal(target(p,0).top,0)
  assert.equal(place(m,0,target(p,0),20),'stale')
  assert.equal(place(m,0,target(p,1),30),null)
  assert.deepEqual(m.piles,[4,9])
})

test('「せーの」に入ったら選択をやり直す。予約を二重に開始しない',()=>{
  const m=position([17],[24,40]),p=pick(m,0,0)
  place(m,1,play(m,1,0,1),10)
  assert.equal(target(p,0).phase,0)
  assert.equal(place(m,0,target(p,0),20),'stale')
  assert.equal(place(m,0,target(pick(m,0,0),0),30),null)
  assert.equal(pick(m,0,0),null)
})

test('対面では画面左からQWERとAD。オンラインの黒側も手前では数字と左右キー',()=>{
  for(const seat of [0,1]){
    for(const [slot,key] of Array.from('1234').entries())assert.deepEqual(shortcut(key,false,seat),{seat,slot})
    assert.deepEqual(shortcut('ArrowLeft',false,seat),{seat,pile:0})
    assert.deepEqual(shortcut('ArrowRight',false,seat),{seat,pile:1})
    for(const key of ['q','Q','d','Tab','Enter',' ','5'])assert.equal(shortcut(key,false,seat),null)
  }
  for(const [slot,key] of Array.from('qWeR').entries())assert.deepEqual(shortcut(key,true,0),{seat:1,slot})
  assert.deepEqual(shortcut('a',true,0),{seat:1,pile:0})
  assert.deepEqual(shortcut('D',true,0),{seat:1,pile:1})
  assert.equal(shortcut('',true,0),null)
})
