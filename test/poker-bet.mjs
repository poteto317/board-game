import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,step} from '../lib/poker/round.ts'
import {validMove} from '../lib/poker/model.ts'
import {legal} from '../lib/poker/bet.ts'
import {passive,act} from './poker-helpers.mjs'

const start=stack=>deal(stack.length,'holdem',{dealer:0,stack})
test('2人なら親がSBで先手、BBは全員コールでも選べる',()=>{
  const r=start([1000,1000])
  assert.equal(r.turn,0)
  assert.deepEqual(r.street,[10,20])
  assert.throws(()=>step(r,0,{key:'check'}))
  assert.equal(legal(r).call,10)
  assert.equal(legal(r).min,40)
  const bb=passive(r)
  assert.equal(bb.turn,1)
  assert.equal(legal(bb).call,0)
  assert.equal(legal(bb).canRaise,true)
  assert.throws(()=>act(bb,'fold'))
  assert.throws(()=>act(bb,'call'))
  const flop=passive(bb)
  assert.equal(flop.stage,'flop')
  assert.equal(flop.turn,1)
  assert.equal(legal(flop).min,20)
  assert.equal(act(flop,'raise',200).street[1],200)
})

test('BBの次から開始、レイズはその段階の合計。前の増額を下回る上乗せは不可',()=>{
  const r=start([1000,1000,1000,1000])
  assert.equal(r.turn,3)
  assert.equal(legal(r).max,1000)
  const a=act(r,'raise',80)
  assert.equal(legal(a).min,140)
  assert.throws(()=>act(a,'raise',139))
  const b=passive(a)
  assert.equal(legal(b).call,70)
  assert.equal(legal(b).max,1000)
  const c=act(b,'raise',160)
  assert.deepEqual(c.paid,[80,160,20,80])
  assert.equal(legal(c).min,240)
  assert.equal(legal(c).call,140)
  assert.deepEqual(r.paid,[0,10,20,0])
})

test('短いオールインの累積が増額分に達すると再レイズできる',()=>{
  for(const amount of [39,40]){
    let r=start([30,amount,1000,1000])
    r=passive(r)
    assert.equal(legal(r).min,30)
    assert.equal(legal(r).canRaise,true)
    assert.throws(()=>act(r,'raise',29))
    r=act(r,'raise',30)
    r=act(r,'raise',amount)
    assert.equal(legal(r).min,amount+20)
    r=passive(r)
    assert.equal(r.turn,3)
    assert.equal(legal(r).canRaise,amount===40)
    if(amount===39)assert.throws(()=>act(r,'raise',59))
    else assert.equal(act(r,'raise',60).turn,2)
  }
})

test('短いBBと最後の1人の支払額、自動進行',()=>{
  const r=start([200,200,7])
  assert.equal(legal(r).call,20)
  assert.equal(legal(r).min,40)
  const single=act(r,'fold')
  assert.ok(single.result)
  assert.equal(single.result.pots.at(-1).amount,3)
  const last=start([100,12])
  assert.equal(legal(last).call,2)
  assert.ok(!legal(last).canRaise)
  assert.throws(()=>act(last,'raise',40))
  assert.equal(passive(last).result.showdown,true)
  for(const stack of [[10,1000],[10,20],[1000,5]])assert.ok(start(stack).result)
})
test('チェック後の少額ベットは再レイズを復活させない',()=>{
  let r=start([1000,1000,27])
  for(let i=0;i<4;i++)r=passive(r)
  assert.equal(r.turn,2)
  assert.equal(legal(r).min,7)
  r=act(r,'raise',7)
  assert.equal(legal(r).min,27)
  assert.equal(legal(r).canRaise,true)
  r=passive(r)
  assert.equal(legal(r).call,7)
  assert.equal(legal(r).canRaise,false)
  assert.equal(passive(r).stage,'turn')
})
test('異物、重複、余分なキー、範囲外の合計、手番違いを弾く',()=>{
  const r=start([1000,1000])
  for(const move of [undefined,{},null,[],{key:'fold',to:0},{key:'call',seat:0},{key:'draw',cards:[2,2]},
    {key:'draw',cards:[52]},{key:'draw',cards:null},{key:'draw',cards:[1,2,3,4,5,6]},
    ...['45',null,NaN,Infinity,2.5,-1,0,Number.MAX_SAFE_INTEGER].map(to=>({key:'raise',to}))]){
    assert.equal(validMove(move),false)
    assert.throws(()=>step(r,0,move))
  }
  for(const amount of [19,20,21,39,1001])assert.throws(()=>act(r,'raise',amount))
  assert.throws(()=>step(r,1,{key:'check'}))
  assert.throws(()=>act(r,'draw',[]))
})
