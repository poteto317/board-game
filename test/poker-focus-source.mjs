import test from 'node:test'
import assert from 'node:assert/strict'
import {activeBook,openBook} from '../lib/player/book.ts'
import {scan,joinBatches,availableBatch} from '../lib/poker/pack.ts'
import {handConflict,practiceEvidence,practiceKey,practiceRound,practiceSets,progress,remember,skipPending} from '../lib/poker/practice.ts'
import {replayPrefix,resultPrefix} from '../lib/poker/records.ts'
import {examples,rows} from './poker-history-scenes.mjs'

function batch(records){
  let last
  const worker=scan(records,b=>{last=b})
  while(!worker.next().done){/* finish all slices */}
  return last
}

test('the active player owns each sample; missing, unreadable and conflicting visits are distinct',async t=>{
  const [h,d,auto,legacy]=examples.map(t=>t.result)
  const make=(record,step,seat=0)=>({record,seat,finding:{step}})
  const item=make(h,24),damaged=make(h,18),conflict=make(h,12)
  assert.equal(practiceEvidence(item),'blocked')
  openBook({tag:'1000000000',name:'本人'},[
    ...rows.map(row=>({...row,revision:1})),
    {key:practiceKey(damaged),value:'broken',revision:1}
  ])
  const book=activeBook()
  t.after(()=>book.close())
  const original=globalThis.fetch
  t.after(()=>{globalThis.fetch=original})
  const blocked=new Set([practiceKey(conflict),replayPrefix+legacy.id,resultPrefix+auto.id])
  globalThis.fetch=async(_url,init)=>{
    const {entries}=JSON.parse(init.body)
    return Response.json({saved:entries.map(e=>!blocked.has(e.key))},{status:409})
  }
  assert.equal(practiceEvidence(item),undefined)
  assert.equal(practiceEvidence(damaged),'blocked')
  assert.equal(book.changed(),false)
  const at=remember(item,'miss')
  remember(item,'solo',at)
  assert.equal(progress(item),'solved')
  assert.equal(practiceEvidence(item).last,'miss')
  assert.equal(practiceEvidence(item).fixed,true)
  assert.equal(practiceEvidence(make(h,24,1)),undefined)
  assert.equal(practiceEvidence(make(h,4)),undefined)
  assert.equal(practiceEvidence(make(d,24)),undefined)

  for(let i=0;i<121;i++)remember(item,'solo')
  const saved=practiceEvidence(item)
  assert.equal(saved.earlier.length,100)
  assert.equal(saved.solo,121)
  assert.equal(saved.miss,1)
  assert.equal(saved.repaired,1)
  const visit={answer:'hint',at:remember(conflict,'hint')}
  assert.equal(practiceEvidence(conflict).last,'hint')
  book.write(replayPrefix+legacy.id,JSON.stringify(examples[3]))
  book.write(resultPrefix+auto.id,JSON.stringify({...auto,at:auto.at+1}))
  await book.flush()
  assert.equal(book.state.sync,'conflict')
  assert.equal(handConflict(h.id),false)
  assert.equal(practiceEvidence(conflict),'blocked')
  assert.equal(practiceEvidence(item).solo,121)
  // Do not give a conflicting unanswered visit a score. Keep the
  // outcome of an already committed answer visible for corrections.
  assert.equal(skipPending(conflict),true)
  assert.equal(skipPending(conflict,visit),false)
  assert.equal(skipPending(conflict,{answer:'reveal'}),false)
  assert.equal(skipPending(item),false)
  assert.equal(skipPending(undefined),false)
  assert.equal(skipPending(make(legacy,1)),true)
  assert.equal(skipPending(make(auto,1)),true)
  const fresh=make(h,4)
  const example={example:'holdem'}
  assert.deepEqual(practiceRound([damaged,item,conflict,example,fresh]),{list:[item,example,fresh],blocked:2})
  assert.deepEqual(practiceRound([conflict]),{list:[],blocked:1})
  const sets=practiceSets([damaged,item,conflict,fresh])
  assert.deepEqual(sets,{all:[item,fresh],review:[],todo:[fresh],blocked:2})
  remember(fresh,'miss')
  assert.deepEqual(practiceSets([fresh]).review,[fresh])
  assert.equal(handConflict(legacy.id),true)
  assert.equal(handConflict(auto.id),true)
  const first=batch([legacy,h]),second=batch([auto,d])
  assert.equal(first.conflicts,1)
  assert.equal(second.conflicts,1)
  const all=joinBatches(first,second)
  assert.equal(availableBatch(all,()=>false),all)
  const reduced=availableBatch(all,id=>id===h.id)
  assert.equal(reduced.checked,4)
  assert.equal(reduced.conflicts,3)
  assert.deepEqual(reduced.hands.map(x=>x.record.id),[d.id])
  assert.ok(reduced.items.length&&reduced.items.every(x=>x.record.id===d.id))
  assert.equal(all.checked,4)
  assert.equal(all.conflicts,2)
  assert.equal(all.failed+all.missing+all.analysisFailed,0)
  assert.deepEqual(all.hands.map(h=>h.record.id),[h.id,d.id])
  book.close()
  assert.equal(practiceEvidence(item),'blocked')
})
