import assert from 'node:assert/strict'
import test from 'node:test'
import {activeBook,openBook} from '../lib/player/book.ts'
import {grade} from '../lib/poker/drill.ts'
import {example} from '../lib/poker/examples.ts'
import {analyze} from '../lib/poker/review.ts'
import {scan,joinBatches,scanIssue,emptyBatch} from '../lib/poker/pack.ts'
import {readResults,readReplay,recordResult} from '../lib/poker/records.ts'
import {examples,rows} from './poker-history-scenes.mjs'

function run(work){
  let n
  do{n=work.next()}while(!n.done)
  return n.value
}

test('both examples use honest pre-decision views and the actual grader without a player',()=>{
  assert.equal(activeBook(),undefined)
  for(const variant of ['holdem','draw']){
    const p=run(example(variant))
    assert.equal(p.v.variant,variant)
    assert.equal(p.v.turn,p.v.seat)
    assert.ok(p.v.shown.every(h=>h===null))
    assert.equal(p.v.result,undefined)
    assert.ok(p.finding.mistake)
    assert.deepEqual(p.finding.best.move,variant==='draw'?{key:'draw',cards:[7]}:{key:'call'})
    assert.equal(run(grade(p,p.finding.best.move)).verdict,'best')
    assert.equal(run(grade(p,p.finding.actual.move)).verdict,'repeat')
    assert.deepEqual(p,run(example(variant)))
  }
  assert.equal(activeBook(),undefined)
})

test('scan publishes stable snapshots per hand, recovers from damaged rows and can be cancelled',()=>{
  openBook({tag:'0000000001',name:'本人'},rows.map(row=>({...row,revision:1})))
  try{
    const r={...examples[0].result,id:'a'.repeat(32),mode:'online',bots:2}
    assert.ok(recordResult(r,{...examples[0],result:r}))
    const list=readResults()
    const batches=[]
    run(scan(list,b=>batches.push(b)))
    assert.equal(batches.length,list.length)
    assert.equal(batches[0].items.length,4)
    assert.equal(batches[0].hands.length,1)
    assert.equal(batches.at(-1).hands.length,list.length-2)
    assert.deepEqual(batches.at(-1).hands.flatMap(h=>h.spots.map(s=>s.item)),batches.at(-1).items)
    const first=batches[0]
    const page=Array.from({length:7}).reduce(prev=>joinBatches(prev,first),first)
    const next=joinBatches(page,first)
    assert.equal(next.checked,9)
    assert.equal(next.hands.length,9)
    assert.equal(page.hands.length,8)
    assert.equal(first.hands.length,1)
    assert.equal(batches[0].checked,1)
    const {checked,items,missing,failed}=batches.at(-1)
    assert.equal(checked,list.length)
    assert.equal(missing,1)
    assert.equal(failed,1)
    assert.ok(items.some(i=>i.record.mode==='online'))
    assert.ok(items.some(i=>i.record.variant==='draw'&&i.finding.step===3))
    assert.ok(items.every(i=>i.finding.mistake&&readReplay(i.record)))
    assert.equal(items.filter(i=>i.record.id===examples[2].result.id).length,0)
    assert.equal(new Set(items.map(i=>i.record.id+'-'+i.finding.step)).size,items.length)
    const mixed=[]
    function* interrupted(g){
      if(g.frames[0].variant==='draw'){yield;throw Error('analysis interrupted')}
      return yield* analyze(g)
    }
    run(scan([1,4,3,0].map(i=>examples[i].result),b=>mixed.push(b),interrupted))
    assert.match(scanIssue(mixed[0]),/分析を完了できません/)
    assert.match(scanIssue(mixed[2]),/分析を完了できません/)
    assert.equal(scanIssue(mixed[3]),undefined)
    assert.match(scanIssue(mixed[3],1),/分析を完了できません/)
    const last=mixed.at(-1)
    assert.equal(last.analysisFailed,1)
    assert.deepEqual(last.hands.map(h=>h.record.id),[examples[0].result.id])
    assert.equal(last.failed,1)
    assert.equal(last.missing,1)
    assert.equal(last.checked,4)
    assert.deepEqual(last.items.map(i=>i.finding.step),[24,12,18,4])
    const published=[]
    const work=scan(list,b=>published.push(b))
    while(!published.length)assert.equal(work.next().done,false)
    work.return()
    assert.equal(work.next().done,true)
    assert.equal(published.length,1)
    assert.equal(published[0].checked,1)
    const drawing=scan([examples[1].result],()=>assert.fail('cancelled during analysis'))
    for(let j=0;j<20;j++)assert.equal(drawing.next().done,false)
    drawing.return()
    run(scan([],()=>assert.fail('empty batch')))
  }finally{activeBook().close()}
})

test('only explain unavailable hands when none survived the scan and late conflicts',()=>{
  assert.equal(scanIssue(emptyBatch),undefined)
  const batch={...emptyBatch,checked:2}
  assert.match(scanIssue({...batch,missing:1,failed:1}),/出題に使える手順がありません/)
  assert.match(scanIssue({...batch,conflicts:2}),/同期.*競合/)
  assert.match(scanIssue({...batch,conflicts:1},1),/同期.*競合/)
  assert.equal(scanIssue({...batch,failed:1}),undefined)
})
