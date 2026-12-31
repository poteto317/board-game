import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pilotPlan,pilotTasks,partKey,assemblePilot,selectBand,bandScores} from '../scripts/reversi/pilot.mjs'
import {observe,drawOpponent,report,championReport} from '../scripts/reversi/rating.mjs'
import {freezeLadder,validateLadder,continuePublished} from '../scripts/reversi/confirmation.mjs'
import {verifyLadder,replay,runRanges} from '../scripts/reversi/trials.mjs'
import {runBatch} from '../scripts/reversi/batches.mjs'
import {propose} from '../scripts/reversi/runPilot.mjs'

const legacy=JSON.parse(readFileSync(new URL('../scripts/reversi/legacy/evidence.json',import.meta.url)))
// Small deterministic test fixture with increasing pilot curves, independent
// of the actual new rankings. Sample counts and both boundary pilots matter.
function fixture(){
  const parts={}
  for(const t of pilotTasks(pilotPlan)){
    const p=t.stage===undefined?Number(t.band===1&&t.id==='hard'):
      t.stage===5?.9-.8*t.k/60:.1+.8*(t.stage*60+t.k-(t.band===1?0:180))/(t.band===1?240:120)
    const vs=t.plan.panel.map((_,i)=>{
      const wins=Math.min(t.count,Math.max(0,Math.round(t.count*8*p)-i*t.count))
      return [t.count-wins,0,0,0,0,0,0,0,wins]
    })
    parts[partKey(t)]={id:t.id,vs}
  }
  const pilot=assemblePilot(legacy.pilot,parts)
  const low=selectBand(legacy.plan.order.slice(0,legacy.plan.order.indexOf('normal')+1),bandScores(pilot[0]),35)
  const middle=Array.from({length:34},(_,i)=>'v2-'+(1024+320*i))
  const top=Array.from({length:30},(_,i)=>'v2-'+(12400+272*i))
  return {sample:{experiment:pilotPlan,pilot},order:[...low,...middle,'hard',...top]}
}
const {sample,order}=fixture()
const blank=()=>freezeLadder(sample,order,legacy)
function winning(){
  const data=blank()
  for(const edge of data.edges)for(let n=0;n<96;n++)
    observe(edge,drawOpponent(edge.key,n,8),[0,0],[2,2])
  data.crown.vs[0][8]=32
  return data
}

test('only unchanged comparisons keep their original series after a rank moves',()=>{
  const first=winning()
  assert.deepEqual(freezeLadder(sample,order,first),first)
  const nextOrder=order.toSpliced(35,1).toSpliced(68,0,'v2-12100')
  const next=freezeLadder(sample,nextOrder,first)
  assert.equal(next.plan.round,4)
  assert.deepEqual(next.edges[36],first.edges[37])
  assert.equal(next.edges[34].round,4)
  assert.equal(report(next.edges[34]).threshold,32000)
  assert.equal(report(next.edges[34]).trials,0)
  assert.deepEqual(next.crown,first.crown)
  assert.equal(championReport(next.crown).threshold,16000)
  const replaced=freezeLadder(sample,order.with(-1,'v2-20480'),first)
  assert.equal(championReport(replaced.crown).threshold,32000)
  assert.equal(championReport(replaced.crown).trials,0)
  const restored=freezeLadder(sample,order,replaced)
  assert.equal(restored.crown.round,5)
  assert.equal(restored.edges[98].round,5)
  assert.equal(restored.edges[97].round,3)
  assert.notEqual(restored.crown.key,first.crown.key)
  assert.doesNotThrow(()=>validateLadder(restored))
  assert.throws(()=>validateLadder({...restored,crown:first.crown}))
  // The earlier measurement must still explain the old order.
  const refreshed=structuredClone(sample)
  const row=refreshed.pilot[1].at(-1).vs[0]
  row[0]++;row[8]--
  const update=freezeLadder(refreshed,order,first)
  assert.doesNotThrow(()=>validateLadder(update))
  assert.deepEqual(update.edges,first.edges)
  assert.equal(update.plan.round,4)
  assert.throws(()=>validateLadder({...update,pilotHistory:[]}))
})

test('another working directory cannot rewind the published alpha budget or catalog',()=>{
  const first=winning()
  const second=freezeLadder(sample,order.with(-1,'v2-20480'),first,first)
  assert.deepEqual(second.releasedRounds,[2,3])
  assert.doesNotThrow(()=>continuePublished(second,first))
  assert.throws(()=>continuePublished(second,winning().plan))
  assert.throws(()=>continuePublished(first,second))
  assert.throws(()=>continuePublished({...second,releasedRounds:[2]},first))
  const stale=structuredClone(first)
  stale.crown.vs[0][8]++
  assert.throws(()=>continuePublished(stale,first))
})

test('confirmation resumes from a contiguous prefix and replays exactly, independently of job count',async()=>{
  const data=winning()
  const edge=data.edges[36]
  edge.vs.forEach(row=>row.fill(0))
  const slots=[]
  await verifyLadder(data,2,10,(d,i)=>slots.push([i,report(d.edges[i]).trials]))
  assert.equal(report(edge).trials,10)
  assert.deepEqual(slots.at(-1),[36,10])
  const once=structuredClone(edge)
  await verifyLadder(data,3,22,()=>{})
  assert.equal(report(edge).trials,22)
  assert.notDeepEqual(edge.vs,once.vs)
  const ranges=runRanges(edge,0,22,10)
  assert.deepEqual(ranges.map(t=>[t.from,t.count]),[[0,10],[10,10],[20,2]])
  assert.deepEqual(edge.vs,runBatch({...ranges[0],count:22}).vs)
  await replay(data,38,2)
  await assert.rejects(replay(data,1,1))
  edge.vs[0][0]++
  await assert.rejects(replay(data,38,1),/reproduce/i)
  await assert.rejects(verifyLadder(data,1,24,()=>{}),/Opponent draws/)
})

test('shortlisting preserves space between interior points when the boundary margin is wider',()=>{
  const ids=propose(sample)
  assert.equal(ids[0],'easy')
  assert.equal(ids[34],'normal')
  assert.equal(ids[69],'hard')
  assert.equal(ids[99],'v2-20480')
  for(const [lo,high] of [[35,69],[70,100]]){
    const ns=ids.slice(lo,high).map(id=>Number(id.slice(3)))
    for(let i=1;i<ns.length;i++){
      const gap=lo===35?ns[i]-ns[i-1]:ns[i-1]-ns[i]
      assert.ok(gap>=(lo===35?96:48),'crowded choices at '+(lo+i+1))
    }
  }
})

test('published comparison counts survive rank movement and reject edits even with unchanged totals',()=>{
  const first=winning()
  const shifted=order.toSpliced(35,1).toSpliced(68,0,'v2-12100')
  const next=freezeLadder(sample,shifted,first,first)
  assert.equal(next.edges[36].key,first.edges[37].key)
  assert.doesNotThrow(()=>continuePublished(next,first))
  const changed=structuredClone(next)
  const row=changed.edges[36].vs.find(r=>r[8]>0)
  row[8]--;row[7]++
  assert.doesNotThrow(()=>validateLadder(changed))
  assert.throws(()=>continuePublished(changed,first),/published comparison/i)
})

test('a continuing champion cannot add games to the published comparison',()=>{
  const first=winning()
  const next=freezeLadder(sample,order.with(35,'v2-1100'),first,first)
  next.crown.vs[0][8]++
  assert.ok(championReport(next.crown).pass)
  assert.throws(()=>continuePublished(next,first),/published comparison/i)
})
