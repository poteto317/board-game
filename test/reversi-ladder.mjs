import test from 'node:test'
import assert from 'node:assert/strict'
import {contrast,distribution,stratum} from '../scripts/reversi/sampling.mjs'
import {pilotPlan,pilotTasks,assemblePilot,bandScores,measurements,partKey,selectBand} from '../scripts/reversi/pilot.mjs'
import {runBatch} from '../scripts/reversi/batches.mjs'
import {parallel,distribute} from '../scripts/reversi/parallel.mjs'
import {duel} from '../scripts/reversi/match.mjs'
import {drawOpponent,observe} from '../scripts/reversi/rating.mjs'

const sum=row=>row.reduce((a,b)=>a+b,0)
test('subtracting common binomial mass preserves the expected difference in ordinary play',()=>{
  for(const [a,b] of [[0,4096],[0,1],[4095,4096],[2047,2048],[192,3840],[2311,2103]]){
    const lo=distribution(a),hi=distribution(b)
    const c=contrast('v2-'+(4096+a),'v2-'+(4096+b))
    assert.ok(c.mass>0&&c.mass<=1)
    assert.equal(lo.length,61)
    assert.ok(Math.abs(sum(lo)-1)<1e-13)
    const mean=p=>p*p+p*(1-p)/60
    const expected=mean(b/4096)-mean(a/4096)
    const conditional=sum(c.upper.map((p,k)=>(p-c.lower[k])*(k/60)**2))
    assert.ok(Math.abs(conditional*c.mass-expected)<1e-12)
    for(let k=0;k<=60;k++){
      assert.equal(c.lower[k]*c.upper[k],0)
      assert.ok(Math.abs((c.upper[k]-c.lower[k])*c.mass-(hi[k]-lo[k]))<1e-13)
    }
  }
  for(const pair of [['normal','v2-4096'],['v1-1000','v1-1600'],['v2-4095','v2-4097']]){
    const c=contrast(...pair)
    assert.equal(c.mass,1)
    assert.deepEqual(c.draw('sample',0),[undefined,undefined])
  }
  assert.throws(()=>contrast('v2-13','v2-13'))
  assert.throws(()=>distribution(-1))
})

test('permutation, seat and trial streams are repeatable and separated',()=>{
  const c=contrast('v2-10','v2-15')
  const a=c.draw('sample',1)
  assert.deepEqual(c.draw('sample',1),a)
  assert.notDeepEqual(c.draw('sample',2),a)
  assert.notDeepEqual(c.draw('other',1),a)
  for(let n=0;n<100;n++){
    const [lo,hi]=c.draw('sample',n)
    for(let seat=0;seat<2;seat++){
      assert.equal(sum(lo[seat]),0)
      assert.ok(sum(hi[seat])>0)
    }
  }
  const p=stratum('sample',1,32)
  assert.equal(sum(p[0]),32)
  assert.equal(sum(p[1]),32)
  assert.notDeepEqual(p[0],p[1])
  assert.deepEqual(stratum('sample',1,32),p)
  assert.throws(()=>stratum('sample',1,61))
})

test('pilot plays both colours with one common panel per band, independent of workers',async()=>{
  const tasks=pilotTasks(pilotPlan).filter(t=>t.kind==='stratum'&&t.stage===0).slice(0,2)
    .map(t=>({...t,count:2,plan:{...t.plan,panel:['v2-59','v2-4096','v2-3080']}}))
  assert.equal(tasks.length,2)
  const a=tasks.map(runBatch)
  assert.deepEqual(await parallel(tasks,2),a)
  for(const {vs} of a)assert.deepEqual(vs.map(sum),[2,2,2])
  assert.notDeepEqual(pilotPlan.bands[1].panel,pilotPlan.bands[2].panel)
})

test('weighted scores count shared endpoints only once and reject incomplete strata',()=>{
  const tasks=pilotTasks(pilotPlan)
  const parts={}
  for(const t of tasks){
    const wins=t.stage===undefined?(t.id==='normal'?0:t.count):Math.floor(t.k*t.count/60)
    parts[partKey(t)]={id:t.id,vs:t.plan.panel.map(()=>[t.count-wins,0,0,0,0,0,0,0,wins])}
  }
  const sample=assemblePilot([],parts)
  assert.equal(sample[1].length,243)
  const score=bandScores(sample[1])
  assert.equal(score('normal'),0)
  assert.equal(score('hard'),1)
  assert.equal(score('v2-4096'),0)
  assert.equal(score('v2-16384'),1)
  assert.ok(score('v2-2048')>.4&&score('v2-2048')<.5)
  assert.throws(()=>score('v2-16385'))
  assert.equal(measurements(sample),sum(tasks.map(t=>2*t.count*8)))
  assert.throws(()=>assemblePilot([],{...parts,[partKey(tasks[42])]:undefined}))
  const bad=structuredClone(sample[1])
  bad.pop()
  assert.throws(()=>bandScores(bad)('v2-16380'))
})

test('shortlists spread choices by score and keep anchors in place',()=>{
  const candidates=['a','b','c','d','e','f','g']
  const score=id=>[0,.025,.248,.56,.75,.996,1][candidates.indexOf(id)]
  assert.deepEqual(selectBand(candidates,score,5),['a','c','d','e','g'])
  assert.throws(()=>selectBand(candidates,score,8))
  assert.throws(()=>selectBand(['g','a'],score,2))
})

test('confirmation batches replay the exact opponent, pair, role, seed and trial sequence',async()=>{
  const plan={panel:['v2-55','v2-16','v2-512','v2-321'],limits:pilotPlan.limits,seed:'check/3'}
  const pair=['v2-65','v2-80']
  const task={kind:'compare',plan,pair,from:4,count:8}
  const expected={vs:plan.panel.map(()=>Array(81).fill(0))}
  for(let n=4;n<12;n++){
    const j=drawOpponent(plan.seed,n,4)
    const [a,b]=contrast(...pair).draw(plan.seed,n)
    const play=(id,s)=>duel(id,plan.panel[j],plan.seed,n,plan.limits,undefined,s)
    observe(expected,j,play(pair[0],a),play(pair[1],b))
  }
  assert.deepEqual(runBatch(task),expected)
  const crown={kind:'crown',plan,pair,from:4,count:1}
  const bins=Array(9).fill(0)
  const [b,w]=duel(...pair,plan.seed,4,plan.limits)
  bins[3*b+w]++
  assert.deepEqual(runBatch(crown),{vs:[bins]})
  const queue=[task,crown],out=[]
  await distribute(2,()=>queue.shift(),(result,t)=>{out[t.kind==='crown'?1:0]=result})
  assert.deepEqual(out,[expected,{vs:[bins]}])
  await assert.rejects(distribute(0,()=>task,()=>{}))
  await assert.rejects(parallel([{kind:'missing',plan}],1),/Unknown experiment/)
})

test('sharing an identical opening never changes the result of either duel',async()=>{
  const {pairedDuels}=await import('../scripts/reversi/match.mjs')
  for(const pair of [['v2-0','v2-1'],['v2-4095','v2-4096'],['v2-66','v2-67'],
    ['v2-4090','v2-4098'],['v1-5000','v1-5200'],['easy','v1-500'],['normal','v2-42']]){
    for(let n=0;n<6;n++){
      const key='prefix/'+pair.join('/'),op=n%2?'v2-1300':'v1-6500'
      const draws=contrast(...pair).draw(key,n)
      const independent=pair.map((id,i)=>duel(id,op,key,n,pilotPlan.limits,undefined,draws[i]))
      assert.deepEqual(pairedDuels(pair,op,key,n,pilotPlan.limits,draws),independent)
    }
  }
})

test('the last sweep shares its 9-ply and 5-ply endpoints and full distribution',()=>{
  const rows=[]
  const sample=(stage,k,value)=>({id:'v2-'+(stage*4096+2048),stage,k,
    vs:Array.from({length:8},()=>[60-value,0,0,0,0,0,0,0,value])})
  rows.push(sample(3,0,0),sample(4,60,60))
  for(let k=1;k<60;k++)rows.push(sample(5,k,60-k))
  const score=bandScores(rows)
  for(const q of [0,1,59,1760,2048,3178,4095])
    assert.ok(Math.abs(score('v2-'+(20480+q))-(1-q/4096))<1e-13)
  assert.equal(score('v2-12288'),0)
  assert.throws(()=>score('v2-24576'))
  const c=contrast('v2-22528','v2-20480')
  const [lo,hi]=c.draw('last interval',0)
  assert.equal(sum(hi[0]),0)
  assert.ok(sum(lo[1])>0)
})
