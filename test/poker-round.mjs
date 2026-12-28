import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,step,nextHand} from '../lib/poker/round.ts'
import {pack,shuffled} from '../lib/poker/cards.ts'
import {act,passive,invariant,seeded,cards} from './poker-helpers.mjs'

const start=(count=4,type='holdem')=>deal(count,type,{dealer:0,deck:pack})
const run=(r,n)=>{while(n-->0)r=passive(r);return r}

test('不正な配札、途中から再戦、終了後の操作を拒否',()=>{
  for(const n of [1,7,2.5,NaN,'3'])assert.throws(()=>start(n))
  assert.throws(()=>start(4,'omaha'))
  for(const options of [{dealer:-1},{dealer:2},{stack:[20,0]},{stack:[10]},{stack:[10,2.5]},{deck:pack.slice(1)},{deck:pack.map(()=>0)}])
    assert.throws(()=>deal(2,'draw',options))
  assert.throws(()=>nextHand(start()))
  const done=act(start(2),'fold')
  assert.throws(()=>step(done,0,{key:'check'}))
})
test('場の札の開き方、固定配札、手番と位置、ラウンドごとの賭けの消去',()=>{
  let r=start()
  const original=JSON.stringify(r)
  for(const [stage,len] of [['flop',3],['turn',4],['river',5]]){
    r=run(JSON.parse(JSON.stringify(r)),4)
    invariant(r)
    assert.equal(r.stage,stage)
    assert.equal(r.board.length,len)
    assert.equal(r.turn,1)
    assert.deepEqual(r.street,[0,0,0,0])
    assert.deepEqual(r.paid,[20,20,20,20])
  }
  assert.equal(JSON.stringify(start()),original)
  r=run(r,4)
  invariant(r)
  assert.equal(r.result.showdown,true)
  const next=nextHand(r)
  assert.equal(next.dealer,1)
  assert.deepEqual(next.start,r.stack)
})
test('場のロイヤルで同点、キッカーでの決着、0点で再開',()=>{
  const fixed=first=>[...cards(first),...pack.filter(c=>!cards(first).includes(c))]
  const r=deal(2,'holdem',{dealer:0,deck:fixed('2h 3h 4h 5h Ts Js Qs Ks As')})
  const shared=passive(act(r,'raise',1000))
  assert.deepEqual(shared.result.delta,[0,0])
  assert.deepEqual(shared.result.pots[0].winners,[0,1])
  const k=deal(2,'holdem',{dealer:0,deck:fixed('As 5s 6d 4d Qh Qc Ts 7d 9c')})
  const over=passive(act(k,'raise',1000))
  assert.deepEqual(over.stack.slice().sort((a,b)=>a-b),[0,2000])
  assert.deepEqual(nextHand(over).start,[1000,1000])
})
test('他の全員が降りたら即精算。返金を勝ち額に含めない',()=>{
  let r=act(start(3),'raise',500)
  r=act(act(r,'fold'),'fold')
  assert.equal(r.result.showdown,false)
  assert.deepEqual(r.board,[])
  assert.deepEqual(r.result.delta,[30,-10,-20])
  assert.deepEqual(nextHand(r).start,[1030,990,980])
  invariant(r)
})

test('交換は自分の札のみで、順番に1回。オールインでも全員交換できる',()=>{
  let r=deal(3,'draw',{dealer:0,stack:[40,80,100]})
  r=act(r,'raise',40)
  r=act(r,'raise',80)
  r=passive(r)
  assert.equal(r.stage,'draw')
  assert.throws(()=>act(r,'call'))
  assert.throws(()=>act(r,'draw',[r.hands[2][0]]))
  assert.throws(()=>act(r,'draw',[r.hands[1][0],r.hands[1][0]]))
  for(const i of [1,2,0]){
    assert.equal(r.turn,i)
    const before=r.hands[i].slice()
    const old=r
    r=act(r,'draw',i?[before[4]]:[])
    assert.deepEqual(old.hands[i],before)
    assert.equal(r.hands[i].filter(c=>before.includes(c)).length,i?4:5)
    invariant(r)
  }
  assert.equal(r.result.showdown,true)
  assert.deepEqual(r.result.pots.map(x=>x.amount),[120,80])
})
test('固定した乱数で残り山2枚の補充を再現でき、元の山と捨て札を保つ',()=>{
  let r=run(start(6,'draw'),6)
  for(let i=0;i<4;i++)r=act(r,'draw',r.hands[r.turn])
  assert.equal(r.deck.length,2)
  assert.equal(r.discard.length,20)
  const before=structuredClone(r)
  const draw=()=>step(r,r.turn,{key:'draw',cards:r.hands[r.turn]},seeded(90))
  const a=draw()
  const expected=shuffled(r.deck.concat(r.discard),seeded(90))
  assert.deepEqual(a.hands[r.turn],expected.slice(0,5))
  assert.deepEqual(a.deck,expected.slice(5))
  assert.deepEqual(a.discard,r.hands[r.turn])
  assert.deepEqual(a,draw())
  assert.deepEqual(r,before)
  invariant(a)
})

test('次のハンドは両方式とも固定した乱数で同じ配札になり、前の結果は不変',()=>{
  for(const variant of ['draw','holdem']){
    const done=act(start(2,variant),'fold')
    const before=structuredClone(done)
    const a=nextHand(done,seeded(76))
    assert.deepEqual(a,nextHand(done,seeded(76)))
    assert.notDeepEqual(a.hands,nextHand(done,seeded(77)).hands)
    assert.deepEqual(done,before)
    invariant(a)
  }
})

test('6人が5枚交換しても自分の交換札やフォールドした札は出ない',()=>{
  const rng=seeded(13)
  for(const fold of [false,true]){
    let r=deal(6,'draw',{dealer:0,deck:shuffled(pack,rng)})
    const dead=fold?r.hands[r.turn].slice():[]
    r=fold?act(r,'fold'):passive(r)
    r=run(r,5)
    assert.equal(r.stage,'draw')
    const seen=new Set()
    while(r.stage==='draw'){
      const i=r.turn,before=r.hands[i].slice()
      assert.ok(!seen.has(i))
      seen.add(i)
      r=act(JSON.parse(JSON.stringify(r)),'draw',before)
      assert.ok(r.hands[i].every(c=>!before.includes(c)&&!dead.includes(c)))
      invariant(r)
    }
    assert.equal(seen.size,fold?5:6)
    assert.equal(r.stage,'final')
    assert.equal(run(r,seen.size).result.showdown,true)
  }
})
test('交換しないときは手札を保ち、前後のベットで適用する金額が独立',()=>{
  const r=run(start(2,'draw'),2)
  const after=act(act(r,'draw',[]),'draw',[])
  assert.deepEqual(after.hands,r.hands)
  assert.equal(after.turn,1)
  assert.equal(after.price,0)
  const raised=act(after,'raise',40)
  assert.equal(raised.paid[1],60)
  assert.equal(act(raised,'fold').result.showdown,false)
})
