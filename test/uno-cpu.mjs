import test from 'node:test'
import assert from 'node:assert/strict'
import {cardOf,deckSize} from '../lib/uno/cards.ts'
import {deal,view,step,validMove} from '../lib/uno/game.ts'
import {decide} from '../lib/uno/cpu.ts'
import {lessons} from '../lib/uno/lesson.ts'

function pick(color,kind,skip=0){
  let seen=0
  for(let id=0;id<deckSize;id++){
    const c=cardOf(id)
    if(c.color===color&&c.kind===kind){if(seen===skip)return id;seen++}
  }
  throw Error('missing '+color+':'+kind)
}
function rng(seed=42){
  let s=seed>>>0
  return ()=>{s=(s*1664525+1013904223)>>>0;return s/0x100000000}
}

test('全難易度で合法手のみ返し1試合完走する',()=>{
  for(const level of ['easy','normal','hard']){
    const r=rng(level.length*17)
    let m=deal(4,0,r)
    for(let i=0;i<600&&!m.order;i++){
      const seat=m.turn
      const mv=decide(view(m,seat),level,r)
      assert.equal(validMove(mv),true)
      m=step(m,seat,mv,r)
    }
    assert.ok(m.order,'match should terminate for '+level)
  }
})

test('L-8500: 他席手札・山札順・他席pendingDrawを差し替えても同一RNGの判断が不変',()=>{
  const rBase=deal(3,0,rng(7))
  const w=pick(null,'wild')
  // 手札1枚が引かれて他席のpendingDrawになっている状況も再現
  const baseHands=[rBase.hands[0].slice(0,5),rBase.hands[1].slice(),rBase.hands[2].slice()]
  const used=new Set([...baseHands.flat(),rBase.topCard,w])
  const rest=[]
  for(let id=0;id<deckSize;id++)if(!used.has(id))rest.push(id)
  const m1=deal(3,0,()=>0,{
    hands:[[w,...baseHands[0]],baseHands[1],baseHands[2]],
    deck:rest,discard:[],topCard:rBase.topCard,activeColor:cardOf(rBase.topCard).color??'red',turn:0
  })
  // 席1・2の手札と山札の順序・中身をすべて入れ替える（枚数だけ同じ）
  const swappedPool=[...baseHands[1],...baseHands[2],...rest].reverse()
  const h1=swappedPool.splice(0,baseHands[1].length)
  const h2=swappedPool.splice(0,baseHands[2].length)
  const m2=deal(3,0,()=>0,{
    hands:[[w,...baseHands[0]],h1,h2],
    deck:swappedPool,discard:[],topCard:rBase.topCard,activeColor:cardOf(rBase.topCard).color??'red',turn:0
  })
  const v1=view(m1,0)
  const v2=view(m2,0)
  assert.deepEqual(v1,v2)
  for(const level of ['easy','normal','hard']){
    assert.deepEqual(decide(v1,level,rng(99)),decide(v2,level,rng(99)))
  }
  // 他席(席1)が pendingDraw を保持していても席0の view には一切漏れない
  const p1=deal(3,0,()=>0,{hands:baseHands,deck:rest.slice(1),discard:[],topCard:rBase.topCard,activeColor:cardOf(rBase.topCard).color??'red',turn:1})
  const p2=deal(3,0,()=>0,{hands:baseHands,deck:rest.slice(2).concat(rest[0]),discard:[],topCard:rBase.topCard,activeColor:cardOf(rBase.topCard).color??'red',turn:1})
  p1.pendingDraw=rest[0];p2.pendingDraw=rest[1]
  assert.equal(view(p1,0).pendingDraw,null)
  assert.equal(view(p2,0).pendingDraw,null)
  assert.deepEqual(view(p1,0),view(p2,0))
})

test('hardはUNO忘れを必ず指摘し、宣言を忘れない。easyは確率で忘れる',()=>{
  const r1=pick('red','1'),r2=pick('red','2'),b1=pick('blue','1'),b2=pick('blue','2')
  let m=deal(2,0,()=>0,{hands:[[r1,r2],[b1,b2]],deck:[pick('green','3'),pick('green','4')],discard:[],topCard:pick('red','5'),activeColor:'red',turn:0})
  m=step(m,0,{key:'play',card:r1})
  assert.equal(m.unoExposed,0)
  assert.deepEqual(decide(view(m,1),'hard',()=>0.99),{key:'catch'})
  assert.deepEqual(decide(view(m,1),'easy',()=>0.1),{key:'catch'})
  assert.notEqual(decide(view(m,1),'easy',()=>0.99).key,'catch')
  // UNO宣言率
  const mUno=deal(2,0,()=>0,{hands:[[r1,r2],[b1,b2]],deck:[pick('green','3')],discard:[],topCard:pick('red','5'),activeColor:'red',turn:0})
  assert.equal(decide(view(mUno,0),'hard',()=>0.99).uno,true)
  assert.equal(decide(view(mUno,0),'easy',()=>0.95).uno,false)
})

test('チュートリアル4段階の期待手がすべて合法で正答・誤答を判別できる',()=>{
  const list=lessons()
  assert.equal(list.length,4)
  for(const l of list){
    assert.equal(validMove({key:'draw'}),true)
    assert.equal(l.expected({key:'draw'}),false)
  }
  assert.equal(list[0].expected({key:'play',card:list[0].view.hand[0]}),true)
  const wild=list[1].view.hand.find(id=>cardOf(id).kind==='wild')
  assert.equal(list[1].expected({key:'play',card:wild,color:'blue'}),true)
  assert.equal(list[1].expected({key:'play',card:wild}),false)
  assert.equal(list[2].expected({key:'play',card:list[2].view.hand[0],uno:true}),true)
  assert.equal(list[2].expected({key:'play',card:list[2].view.hand[0],uno:false}),false)
  assert.equal(list[3].expected({key:'play',card:list[3].view.hand[0]}),true)
})
