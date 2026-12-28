import assert from 'node:assert/strict'
import test from 'node:test'
import {attempt,correct,exercises,grade,restore} from '../lib/poker/drill.ts'
import {InvalidMove} from '../lib/poker/model.ts'
import {replay} from '../lib/poker/replay.ts'
import {analyze,review,verdict} from '../lib/poker/review.ts'
import {examples} from './poker-history-scenes.mjs'

function run(work){
  let n
  do{n=work.next()}while(!n.done)
  return n.value
}
function set(i){
  const record=examples[i].result,game=replay(examples[i],record)
  const findings=run(analyze(game))
  return {game,findings,items:exercises(record,game,findings)}
}
const holdem=set(0),draw=set(1)

test('the grader owns the result used by feedback and the first visit',()=>{
  for(const hint of [true,false]){
    assert.equal(attempt(undefined,hint),'reveal')
    assert.equal(correct(undefined),false)
    for(const verdict of ['best','also','repeat','retry']){
      const good=verdict==='best'||verdict==='also'
      assert.equal(correct({verdict}),good)
      assert.equal(attempt({verdict},hint),good?hint?'hint':'solo':'miss')
    }
  }
})

test('only my flagged decisions, in review order, immediately before acting',()=>{
  const {game,items}=holdem
  assert.deepEqual(items.map(i=>i.finding.step),[24,12,18,4])
  for(const item of items){
    const p=restore(item,game)
    assert.equal(p.v,game.frames[item.finding.step-1])
    assert.equal(p.v.turn,p.v.seat)
    assert.equal(p.v.result,undefined)
    assert.ok(p.v.shown.every(h=>h===null))
    assert.equal(p.v.log.length,item.finding.step+1)
    assert.deepEqual(Object.keys(p).sort(),['finding','initial','v'])
  }
  assert.equal(restore(items[3],game).v.board.length,0)
  for(const i of [2,5])assert.deepEqual(set(i).items,[])
  const close=set(6)
  assert.ok(close.findings.some(f=>!f.mistake&&f.gap>0))
  assert.ok(close.items.every(i=>i.finding.mistake))
})

test('reject a changed seat, move, step, game or opponent choice',()=>{
  const {game,items:[item]}=holdem
  assert.equal(restore(item,null),null)
  const changed={...item.finding.actual,move:{key:'call'}}
  for(const edit of [{seat:1},{record:{...item.record,count:2}},{record:{...item.record,variant:'draw'}},
    ...[{step:0},{step:1},{step:25},{mistake:false},{actual:changed}].map(x=>({finding:{...item.finding,...x}}))]){
    assert.equal(restore({...item,...edit},game),null)
  }
  assert.deepEqual(exercises(item.record,game,[{...item.finding,step:1}]),[])
})

test('repeating a fold, matching an all-in and illegal actions',()=>{
  const p=restore(holdem.items[0],holdem.game)
  assert.equal(run(grade(p,{key:'fold'})).verdict,'repeat')
  const answer=run(grade(p,{key:'call'}))
  assert.equal(answer.verdict,'best')
  assert.equal(answer.advice.actual.cost,980)
  assert.throws(()=>run(grade(p,{key:'raise',to:1000})),InvalidMove)
})

test('recompute the threshold for the exact answer, including a better custom bet',()=>{
  const p=restore(holdem.items[1],holdem.game)
  const bet=to=>run(grade(p,{key:'raise',to}))
  for(const to of [19,59.5,981])assert.throws(()=>bet(to),InvalidMove)
  assert.equal(bet(58).verdict,'retry')
  const close=bet(59)
  assert.equal(close.advice.threshold,6)
  assert.equal(close.advice.gap,5)
  assert.equal(close.verdict,'also')
  assert.equal(verdict(120,6,0).mistake,false)
  assert.equal(verdict(120,6.0001,0).mistake,true)
  assert.equal(bet(60).verdict,'best')
  const higher=bet(980)
  assert.equal(higher.verdict,'best')
  assert.ok(higher.advice.best.net>p.finding.best.net)
  assert.deepEqual(higher.advice.best.move,{key:'raise',to:980})
})

test('draw order does not matter, keeping five is allowed and later decisions use known discards',()=>{
  const {game,items}=draw
  const p=restore(items.find(i=>i.finding.step===3),game)
  assert.deepEqual(p.v.hand,examples[1].hand)
  const swap=cards=>run(grade(p,{key:'draw',cards}))
  assert.equal(swap([]).verdict,'best')
  assert.equal(swap(p.v.hand.slice().reverse()).verdict,'repeat')
  const [a,b]=p.v.hand
  assert.deepEqual(swap([a,b]),swap([b,a]))
  for(const cards of [[a,a],[examples[1].after[0]]])assert.throws(()=>swap(cards),InvalidMove)
  const later=restore(items.find(i=>i.finding.step===5),game)
  assert.deepEqual(later.initial,examples[1].hand)
  assert.deepEqual(later.v.hand,examples[1].after)
  const move=later.finding.best.move
  assert.deepEqual(run(grade(later,move)).advice,run(review(later.v,move,examples[1].hand)))
})

test('ties count even when the player chose a different amount',()=>{
  const p=restore(draw.items.find(i=>i.finding.step===5),draw.game)
  const v={...p.v,start:[1960,40],stack:[1940,20]}
  const finding={...run(review(v,{key:'check'},p.initial)),step:5}
  assert.ok(finding.mistake)
  const answer=run(grade({...p,v,finding},{key:'raise',to:500}))
  assert.equal(answer.advice.best.move.to,20)
  assert.equal(answer.verdict,'best')
})
