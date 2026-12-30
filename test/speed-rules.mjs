import assert from 'node:assert/strict'
import test from 'node:test'
import {red} from '../lib/daifugo/cards.ts'
import {adjacent,advance,deal,left,place,visible} from '../lib/speed/match.ts'
import {position,play} from './speed-fixture.mjs'

test('52枚を色別に配り、公開された8枚と中央以外は見せない',()=>{
  for(let i=0;i<60;i++){
    const m=deal(0),b=visible(m)
    assert.deepEqual(Object.keys(b).sort(),['flipAt','hands','phase','piles','ready','stock','stuck','winner'])
    assert.deepEqual(b.stock,[21,21])
    for(const s of [0,1]){
      assert.equal(left(b,s),25)
      assert.equal(b.hands[s].length,4)
      assert.ok([...b.hands[s],...m.packs[s],b.piles[s]].every(card=>red(card)===(s===0)))
    }
    const ids=[...b.hands.flat(),...b.piles,...m.packs.flat()].sort((a,b)=>a-b)
    assert.deepEqual(ids,Array.from({length:52},(_,i)=>i))
    if(b.stuck)assert.equal(b.flipAt,1000)
  }
})

test('2と3、KとA、Aと2が両向きにつながり、同じ数字やジョーカーは置けない',()=>{
  for(let a=0;a<52;a++)for(let b=0;b<52;b++){
    const rank=x=>(Math.floor(x/4)+2)%13+1
    const dist=Math.abs(rank(a)-rank(b))
    assert.equal(adjacent(a,b),dist===1||dist===12)
  }
  assert.ok(adjacent(0,48)&&adjacent(44,40)&&adjacent(44,48))
  for(const bad of [52,53,null,-1,{},4.02,'4',undefined])assert.ok(!adjacent(0,bad)&&!adjacent(bad,0))
})

test('札ID、台、公開枠、操作番号が違う要求は山も消費しない',()=>{
  const m=position([5,9],[12],[0,28],[13]),p=play(m,0,0,0),before=structuredClone(m)
  for(const bad of [null,[],{},play(m,0,0,1),{...p,slot:'0'},{...p,slot:4},{...p,pile:'0'},
    {...p,top:1},{...p,pile:2},{...p,phase:-1},{...p,card:9},{...p,slot:2,card:null}]){
    assert.ok(place(m,0,bad,0))
    assert.deepEqual(m,before)
  }
  assert.equal(place(m,0,p,10),null)
  assert.deepEqual(m.piles,[5,28])
  assert.deepEqual(m.hands[0],[13,9,null,null])
  assert.equal(left(m,0),2)
  assert.ok(place(m,0,p,20))
  assert.equal(place(m,0,play(m,0,1,0),30),null)
  assert.equal(m.hands[0][1],null)
  assert.equal(place(m,0,play(m,0,0,0),40),null)
  assert.equal(m.winner,0)
  assert.ok(place(m,1,play(m,1,0,0),50))
})

test('同じ台は先着、左右の別の台を狙った手は両方が成立',()=>{
  const m=position([5,9,13],[4,24])
  const other=play(m,1,0,0),right=play(m,1,1,1)
  assert.equal(place(m,0,play(m,0,0,0),12),null)
  assert.ok(place(m,1,other,13))
  assert.equal(place(m,1,right,14),null)
  assert.deepEqual(m.piles,[5,24])
  const old=play(m,1,0,0)
  assert.equal(place(m,0,play(m,0,1,0),15),null)
  assert.ok(adjacent(old.card,m.piles[0]))
  assert.ok(place(m,1,old,16))
})

test('相手が最後に置くと再配りに切り替わり、直前の通常操作では予約できない',()=>{
  const m=position([17],[24,40])
  const old=play(m,0,0,0)
  assert.equal(place(m,1,play(m,1,0,1),0),null)
  assert.ok(m.stuck)
  assert.equal(m.flipAt,null)
  assert.ok(place(m,0,old,10))
  assert.ok(place(m,0,play(m,0,0,1),20))
  assert.equal(place(m,0,play(m,0,0,0),30),null)
  assert.ok(place(m,0,play(m,0,0,0),40))
  assert.deepEqual(visible(m).hands[0],[17,null,null,null])
  assert.equal(advance(m,8000),false)
  assert.equal(place(m,1,play(m,1,1,1),8000),null)
  assert.equal(advance(m,8999),false)
  assert.equal(advance(m,9000),true)
  assert.deepEqual(m.piles,[17,40])
  assert.equal(m.winner,'draw')
  assert.ok(!advance(m,9500))
})

test('片方の山が残るときはそちらは自動、空なら選んだ1枚で上がれる',()=>{
  const m=position([17],[24,40],[0,28],[],[12,8])
  assert.equal(place(m,1,play(m,1,0,1),0),null)
  assert.deepEqual(m.ready,[false,true])
  assert.ok(place(m,1,play(m,1,0,1),1))
  assert.equal(place(m,0,play(m,0,0,0),5),null)
  assert.ok(advance(m,1005))
  assert.equal(m.winner,0)
  assert.equal(left(m,1),2)
  assert.deepEqual(m.piles,[17,12])
})

test('両者が詰まり続けても一度に台札を何度もめくらない',()=>{
  const m=position([5,17],[40],[0,28],[37,33,18],[8,32])
  assert.equal(place(m,0,play(m,0,0,0),0),null)
  assert.ok(m.stuck)
  assert.equal(m.flipAt,1000)
  assert.equal(advance(m,999),false)
  assert.ok(advance(m,5000))
  assert.deepEqual(m.piles,[33,32])
  assert.equal(m.flipAt,6000)
  assert.ok(!advance(m,5000))
  assert.ok(advance(m,6000))
  assert.deepEqual(m.piles,[37,8])
  assert.ok(!m.stuck)
  assert.equal(m.phase,3)
})
