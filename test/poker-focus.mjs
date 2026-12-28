import assert from 'node:assert/strict'
import test from 'node:test'
import {focusReport,mix,practiceSet,rate} from '../lib/poker/focus.ts'
import {handTopics,topics} from '../lib/poker/topics.ts'
import {replay} from '../lib/poker/replay.ts'
import {analyze} from '../lib/poker/review.ts'
import {repair,startTry} from '../lib/training/track.ts'
import {examples} from './poker-history-scenes.mjs'

function sample(n,items,more={},variant='holdem'){
  const record={...examples[0].result,variant,id:n.toString(16).padStart(32,'0'),at:100000+n}
  const counts=Object.fromEntries(topics.map(k=>[k,0]))
  const spots=items.map(([topic,step,gap=10,a='fold',b='call'])=>{
    counts[topic]++
    const est=m=>({move:typeof m==='string'?{key:m}:m})
    return {topic,item:{record,seat:2,finding:{step,mistake:true,gap,actual:est(a),best:est(b)}}}
  })
  for(const [k,v] of Object.entries(more))counts[k]+=v
  return {record,counts,spots}
}
function real(i){
  const record=examples[i].result
  const game=replay(examples[i]),job=analyze(game)
  let f
  do{f=job.next()}while(!f.done)
  return handTopics(record,game,f.value)
}
const attempts=(...answers)=>answers.reduce((prev,a,i)=>startTry(prev,a,100+i),undefined)
const steps=items=>items.map(x=>x.finding.step)
const facts=(hands,tracks={},variant='holdem',lost=()=>false)=>
  focusReport(hands,variant,item=>tracks[item.finding.step],lost)

test('the denominator includes good choices, even in hands without a question; variants and repeated rows stay separate',()=>{
  const hands=[0,1,2,5,6].map(real)
  const report=facts([...hands,hands[0]])
  assert.equal(report.hands,4)
  assert.equal(report.decisions,9)
  assert.equal(report.mistakes,5)
  assert.equal(rate(report.mistakes,report.decisions),56)
  assert.equal(rate(0,0),null)
  assert.equal(rate(0,3),0)
  const mid=report.groups.find(g=>g.topic==='middle')
  assert.equal(mid.affected,1)
  assert.equal(mid.decisions,4)
  assert.equal(mid.mistakes,2)
  assert.equal(mid.trend,undefined)
  assert.equal(mid.priority,2)
  assert.equal(report.stats.tries,0)
  assert.equal(report.groups.find(g=>g.topic==='pressure').decisions,3)
  const draw=facts(hands,{},'draw')
  assert.equal(draw.hands,1)
  assert.equal(draw.decisions,3)
  assert.equal(draw.mistakes,3)
  assert.ok(draw.groups.some(g=>g.topic==='exchange'))
  const good=facts([hands[3]])
  assert.equal(good.groups.length,1)
  assert.equal(good.decisions,1)
  assert.deepEqual(mix(good),[])
  assert.deepEqual(practiceSet(good.groups[0]),[])
  assert.equal(facts([hands[2]]).decisions,0)
  assert.deepEqual(mix(facts([])),[])
})

test('latest first attempt sets priority while all visits count, including corrections but not as extra attempts',()=>{
  const h=sample(2,Array.from({length:7},(_,i)=>['opening',i+1]))
  const tracks={1:attempts('solo','miss','reveal'),2:attempts('miss'),3:attempts('hint'),
    4:repair(attempts('reveal'),100),5:attempts('miss','solo'),6:attempts('solo')}
  const r=facts([h],tracks)
  const [g]=r.groups
  assert.deepEqual(g.stats,{tries:9,solo:3,hint:1,miss:3,reveal:2,repaired:1})
  assert.deepEqual(r.stats,g.stats)
  assert.equal(rate(g.stats.solo,g.stats.tries),33)
  assert.deepEqual(steps(g.retry),[1,2,3,4])
  assert.deepEqual(steps(g.fresh),[7])
  assert.deepEqual(steps(g.mastered),[5,6])
  assert.deepEqual(steps(practiceSet(g)),[1,2,3,4,7])
  assert.deepEqual(steps(g.ordered),[1,2,3,4,7,5,6])
  assert.equal(g.priority,4)
  assert.deepEqual(steps(r.retry),[1,2,3,4])
  assert.equal(facts([sample(5,[['closing',1]])],{1:tracks[4]}).groups[0].priority,3)
  const many={...attempts('solo'),solo:201}
  assert.equal(facts([h],{1:many}).stats.tries,201)
  const one=sample(7,[['pressure',1]])
  assert.equal(facts([one],{1:attempts('miss','solo')}).groups[0].priority,0)
  assert.equal(facts([one],{1:attempts('solo','hint')}).groups[0].priority,3)
})

test('only the highest weight in each hand counts; mixed rounds take retries first then rotate through themes',()=>{
  const a=sample(1,[['opening',1],['opening',2],['opening',3],['middle',4],['middle',5],['middle',6]])
  const tracks={1:attempts('miss'),2:attempts('reveal')}
  const r=facts([a],tracks)
  assert.deepEqual(steps(practiceSet(r.groups[0])),[1,2,3])
  assert.deepEqual(steps(mix(r)),[1,2,3,4,5])
  const copy=mix(r)
  const b=sample(2,[['middle',7],['middle',8]])
  const next=facts([a,b],{...tracks,7:attempts('hint')})
  assert.deepEqual(next.groups.map(g=>[g.topic,g.priority]),[['middle',5],['opening',4]])
  assert.deepEqual(steps(mix(next)),[7,1,2,8,3])
  assert.deepEqual(steps(copy),[1,2,3,4,5])
  const solved=facts([a],Object.fromEntries([1,2,3,4,5,6].map(i=>[i,attempts('solo')])))
  assert.deepEqual(steps(mix(solved)),[1,4,2,5,3])
  assert.deepEqual(steps(practiceSet(solved.groups[0])),[1,2,3])
  assert.equal(solved.retry.length,0)
  assert.deepEqual(steps(mix(facts([a],{1:attempts('solo'),2:attempts('solo'),3:attempts('solo')}))),[4,5,6])
})

test('rank reflects repeated hands and opportunity share; same class orders by difficulties, gap, recency and step',()=>{
  const a=sample(2,[['opening',1,100],['opening',2,80],['closing',3],['middle',4]],{opening:5})
  const b=sample(1,[['opening',5,100],['closing',6],['opening',7,100],['middle',8]],{middle:1})
  const r=facts([a,b])
  assert.deepEqual(r.groups.map(g=>g.topic),['closing','middle','opening'])
  assert.deepEqual(steps(r.groups[2].ordered),[1,5,7,2])
  assert.deepEqual(steps(facts([a,b],{1:attempts('miss'),2:attempts('hint','miss')}).groups[0].ordered),[2,1,5,7])
  const x=sample(3,[['opening',11],['middle',12]])
  const y=sample(4,[['middle',13]])
  assert.equal(facts([x,y],{11:attempts('miss')}).groups[0].topic,'opening')
})

test('a tendency needs the same kind of miss in two distinct hands and never includes the specific card or target',()=>{
  const draw=(...cards)=>({key:'draw',cards})
  const raise=to=>({key:'raise',to})
  for(const [a,b,kind] of [['fold',raise(60),'fold'],[raise(90),'fold','stay'],
    [raise(100),raise(40),'excess'],['check',raise(20),'passive'],[raise(20),raise(40),'passive'],
    [draw(1),draw(),'many'],[draw(),draw(2),'few'],[draw(1),draw(2),'selection']]){
    const variant=a.key==='draw'?'draw':'holdem',topic=variant==='draw'?'exchange':'response'
    const one=sample(1,[[topic,1,10,a,b],[topic,2,9,a,b]],{},variant)
    const two=sample(2,[[topic,3,8,a,b]],{},variant)
    assert.equal(facts([one,one],{},variant).groups[0].trend,undefined)
    assert.deepEqual(facts([one,two],{},variant).groups[0].trend,{kind,hands:2})
  }
})

test('a late hand conflict excludes the entire hand; an invalid visit affects practice only',()=>{
  const a=sample(1,[['pressure',1],['opening',2],['opening',3]])
  const b=sample(2,[['middle',4]])
  const r=facts([a,b],{1:'blocked',2:attempts('solo'),3:'blocked',4:attempts('miss')},'holdem',id=>id===b.record.id)
  assert.equal(r.conflicts,1)
  assert.equal(r.blocked,2)
  assert.equal(r.hands,1)
  assert.equal(r.decisions,3)
  assert.equal(r.mistakes,3)
  assert.equal(r.stats.tries,1)
  assert.equal(r.retry.length,0)
  assert.deepEqual(steps(mix(r)),[2])
  const blocked=r.groups.find(g=>g.topic==='pressure')
  assert.equal(blocked.mistakes,1)
  assert.equal(blocked.priority,0)
  assert.equal(blocked.fresh.length+blocked.retry.length+blocked.mastered.length,0)
  assert.deepEqual(practiceSet(blocked),[])
  assert.deepEqual(mix(facts([a],{1:'blocked',2:'blocked',3:'blocked'})),[])
})
