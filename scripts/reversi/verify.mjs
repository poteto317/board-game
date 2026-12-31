import assert from 'node:assert/strict'
import {parallel} from './parallel.mjs'
import {merge,newEdge,report,planOrder} from './rating.mjs'

// Retain the measurements behind each historical order. A later pilot may
// rescore the very same IDs, even when no candidate is added or removed.
export function historyAfter({plan,pilot,pilotHistory=[]}){
  const chosen=new Set(plan.order)
  const snapshot=pilot.filter(row=>chosen.has(row.id))
  assert.deepEqual(planOrder(snapshot,plan.order),plan.order)
  return [...pilotHistory,structuredClone(snapshot)]
}

// Freeze the measured order before looking at any confirmation results.
export function freeze({experiment,pilot},ids,previous){
  const order=planOrder(pilot,ids)
  const plan={...experiment,order,round:1}
  if(previous){
    assert.deepEqual(previous.experiment,experiment)
    plan.round=previous.plan.round+1
    plan.previous=[...previous.plan.previous??[],previous.plan.order]
  }
  const edges=order.slice(1).map((_,i)=>{
    const edge=newEdge(plan,i)
    if(edge.round===plan.round)return edge
    const old=previous.edges[previous.plan.order.indexOf(edge.pair[0])]
    assert.equal(old.round,edge.round)
    assert.deepEqual(old.pair,edge.pair)
    assert.equal(old.conditions,edge.conditions)
    return old
  })
  const pilotHistory=previous?historyAfter(previous):[]
  return {experiment,plan,pilot,edges,pilotHistory}
}

function batches(plan,index,from,to){
  const tasks=[]
  const chunk=plan.order.slice(index,index+2).includes('hard')?1:128
  for(;from<to;from+=chunk)tasks.push({kind:'verify',plan,index,from,count:Math.min(chunk,to-from)})
  return tasks
}

// Replay exactly the recorded number of trials, regardless of the original
// checkpoint schedule. No file is written or appended to in this mode.
export async function replayEdge({plan,edges},level,jobs){
  assert.ok(Number.isSafeInteger(level)&&level>=2&&level<=100,'Invalid upper level')
  const index=level-2,edge=edges[index]
  const fresh=newEdge(plan,index)
  const {trials}=report(edge)
  for(const result of await parallel(batches(plan,index,0,trials),jobs))merge(fresh,result)
  assert.deepEqual(fresh,edge,'Trials do not reproduce at level '+level)
}

export function nextBatches({plan,edges},max){
  const tasks=[]
  for(let i=98;i>=0;i--){
    const edge=edges[i]
    const {trials,pass}=report(edge)
    if(pass)continue
    const slow=edge.pair.includes('hard')
    const to=Math.min(max,trials+Math.min(slow?64:4096,Math.max(slow?32:512,trials)))
    tasks.push(...batches(plan,i,trials,to))
  }
  return tasks
}

export function status(edges){
  const reports=edges.map(report)
  return {
    passed:reports.filter(r=>r.pass).length,
    games:reports.reduce((s,r)=>s+r.games,0),
    pending:reports.flatMap((r,i)=>r.pass?[]:[i+2])
  }
}

export async function verify(data,jobs,max,checkpoint){
  for(;;){
    const tasks=nextBatches(data,max)
    if(!tasks.length)return status(data.edges)
    let completed=0
    const out=await parallel(tasks,jobs,()=>{
      if(++completed%128===0)console.log(new Date().toISOString(),'batches',completed,'/',tasks.length)
    })
    for(const [i,batch] of out.entries()){
      const edge=data.edges[tasks[i].index]
      assert.deepEqual(batch.pair,edge.pair)
      assert.equal(batch.round,edge.round)
      assert.equal(batch.conditions,edge.conditions)
      merge(edge,batch)
    }
    checkpoint(data)
    const {passed,games}=status(data.edges)
    console.log(new Date().toISOString(),{passed,games})
  }
}
