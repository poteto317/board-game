import assert from 'node:assert/strict'
import {distribute,parallel} from '../reversi/parallel.mjs'
import {maxTrials,observe,report,taskOf,testCount} from './rating.mjs'

const chunk=({type,pair})=>pair.includes('hard')?1:type==='panel'?2:4

// Commit trials strictly by number. A game that happens to finish early can
// never change the counts or the moment at which a comparison stops.
export async function verify({label,batches},work,jobs,save){
  const count=testCount(work.plan)
  const states=work.tests.map((test,i)=>{
    const {trials,pass}=report(test,work.round,count)
    return {i,test,size:chunk(test),next:trials,committed:trials,buffer:new Map(),done:pass}
  })
  function pull(){
    let best
    for(const s of states){
      if(s.done||s.next>=maxTrials[s.test.type]||s.next-s.committed>=2*jobs*s.size)continue
      if(!best||s.next<best.next)best=s
    }
    if(!best)return
    const size=Math.min(best.size,maxTrials[best.test.type]-best.next),from=best.next
    best.next+=size
    return {...taskOf(label,best.test,work.round,work.plan,from,size),i:best.i}
  }
  function accept(rows,{i,from}){
    const s=states[i]
    if(s.done)return
    s.buffer.set(from,rows)
    let r
    while(!s.done&&s.buffer.has(s.committed)){
      const batch=s.buffer.get(s.committed)
      s.buffer.delete(s.committed)
      for(const row of batch){
        observe(s.test,row)
        s.committed++
        r=report(s.test,work.round,count)
        if(r.pass){s.done=true;break}
      }
    }
    if(r)save(work,i,r)
  }
  await distribute(jobs,pull,accept,batches)
  return work.tests.map(t=>report(t,work.round,count))
}

export async function replay({label,batches},evidence,index,jobs){
  const test=evidence.tests[index]
  assert.ok(test,'Unknown comparison')
  const {trials}=report(test,evidence.round,testCount(evidence.plan)),tasks=[]
  for(let from=0;from<trials;from+=chunk(test))
    tasks.push(taskOf(label,test,evidence.round,evidence.plan,from,Math.min(chunk(test),trials-from)))
  const copy={...test,vs:test.vs.map(bins=>bins.map(()=>0))}
  for(const rows of await parallel(tasks,jobs,undefined,batches))for(const row of rows)observe(copy,row)
  assert.deepEqual(copy.vs,test.vs,'These games do not reproduce the record')
  return trials
}
