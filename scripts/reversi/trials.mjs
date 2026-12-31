import assert from 'node:assert/strict'
import {distribute,parallel} from './parallel.mjs'
import {pilotPlan} from './pilot.mjs'
import {report,championReport,merge} from './rating.mjs'
import {standings,validateLadder} from './confirmation.mjs'

function chunk(edge){
  if(edge.pair.includes('hard'))return 1
  if(edge.band===2)return 2
  if(edge.band===1)return 8
  return edge.pair.some(id=>id==='normal'||Number(id.slice(3))>10000)?32:128
}

function task({kind,pair,band,key},from,count){
  const plan={panel:pilotPlan.bands[band]?.panel,limits:pilotPlan.limits,seed:key}
  return {kind,pair,plan,from,count}
}

export function runRanges(edge,from,end,size=chunk(edge)){
  assert.ok(Number.isSafeInteger(size)&&size>0)
  const ranges=[]
  for(;from<end;from+=size)ranges.push(task(edge,from,Math.min(size,end-from)))
  return ranges
}

const result=edge=>edge.kind==='crown'?championReport(edge):report(edge)

// Keep each comparison's trials in strict index order. A faster game can
// finish first, but can never affect the stopping rule or skip an index.
export async function verifyLadder(data,jobs,max,checkpoint){
  assert.ok(Number.isSafeInteger(max)&&max>0)
  validateLadder(data)
  const states=[...data.edges,data.crown].map((edge,i)=>{
    const {trials,pass}=result(edge)
    return {i,edge,pass,committed:trials,next:trials,size:chunk(edge),buffer:new Map()}
  })
  function pull(){
    let best
    for(const s of states){
      if(s.pass||s.next>=max||s.next-s.committed>=16*jobs*s.size)continue
      if(!best||s.next/s.size<best.next/best.size||
        (s.next/s.size===best.next/best.size&&s.size<best.size))best=s
    }
    if(!best)return
    const count=Math.min(best.size,max-best.next)
    const work={...task(best.edge,best.next,count),i:best.i}
    best.next+=count
    return work
  }
  function accept(batch,{i,from,count}){
    const s=states[i]
    if(s.pass)return
    s.buffer.set(from,{batch,count})
    while(!s.pass&&s.buffer.has(s.committed)){
      const item=s.buffer.get(s.committed)
      s.buffer.delete(s.committed)
      merge(s.edge,item.batch)
      s.committed+=item.count
      const r=result(s.edge)
      assert.equal(r.trials,s.committed)
      s.pass=r.pass
      checkpoint(data,i,r)
    }
  }
  await distribute(jobs,pull,accept)
  return standings(data)
}

export async function replay(data,level,jobs){
  assert.ok(level==='crown'||(Number.isInteger(level)&&level>=2&&level<=100),'Invalid level')
  const edge=level==='crown'?data.crown:data.edges[level-2]
  const {trials}=result(edge)
  const copy={vs:edge.vs.map(row=>row.map(()=>0))}
  for(const part of await parallel(runRanges(edge,0,trials),jobs))merge(copy,part)
  assert.deepEqual(copy.vs,edge.vs,'Trials do not reproduce for '+level)
}
