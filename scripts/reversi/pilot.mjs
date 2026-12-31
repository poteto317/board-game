import assert from 'node:assert/strict'
import {merge,pilotScore} from './rating.mjs'
import {distribution} from './sampling.mjs'
import {masterIndex} from '../../lib/cpu/reversiProfile.ts'
import {experiment} from './experiment.mjs'
import {interval,stages,nextStage} from '../../lib/cpu/reversiStages.ts'

const ids=values=>values.map(n=>'v2-'+n)
export const pilotPlan={
  seed:'reversi-52-v2',limits:experiment.limits,stages,interval,nextStage,
  bands:[
    {panel:experiment.panel,from:'easy',to:'normal',size:35},
    {panel:ids([3200,4400,5800,7100,8400,9750,11000,12350]),from:'normal',to:'hard',size:36},
    {panel:ids([11200,12200,13000,13900,14600,15400,16200,16900]),from:'hard',to:'v2-20480',size:31}
  ]
}

// Each pair of colours belongs to exactly one anchor or stratum.
// Index the seed by band so both measurements of the same anchor are independent.
export function pilotTasks(config){
  const tasks=[]
  for(const band of [1,2]){
    const {panel}=config.bands[band]
    const plan={seed:config.seed+'/band/'+band,panel,limits:config.limits}
    for(const id of band===1?['hard','normal']:['hard']){
      const count=id==='normal'?64:16
      const chunk=id==='normal'?4:1
      for(let from=0;from<count;from+=chunk)tasks.push({kind:'pilot',plan,id,band,from,count:chunk})
    }
    const first=band===1?0:3
    const last=band===1?3:5
    for(let stage=first;stage<=last;stage++){
      // The last (5 → 3) sweep reuses both already measured endpoints.
      const endpoint=stage===3&&band===1||stage===4
      for(let k=stage===5?1:0;k<=(endpoint?60:59);k++){
        const id='v2-'+(stage*interval+interval/2)
        const extra=k<2||k>=59?2:1
        const samples=extra*[32,32,24,10,6,6][stage]
        const chunk=[8,8,4,2,1,1][stage]
        for(let from=0;from<samples;from+=chunk)
          tasks.push({kind:'stratum',plan,id,band,stage,k,from,count:chunk})
      }
    }
  }
  return tasks
}

export const partKey=t=>[t.band,t.id,t.k,t.from].join('/')
const rowKey=t=>t.stage===undefined?t.id:t.stage+'/'+t.k

// Retain the joint black/white histogram, not just a rounded pilot score.
function expectedRows(config){
  const rows=[null,new Map(),new Map()]
  for(const t of pilotTasks(config)){
    const band=rows[t.band],key=rowKey(t)
    if(!band.has(key))band.set(key,{id:t.id,...(t.kind==='stratum'?{stage:t.stage,k:t.k}:{}),count:0})
    band.get(key).count+=t.count
  }
  return rows
}

export function checkPilot(pilot,original){
  assert.equal(pilot.length,3)
  assert.deepEqual(pilot[0],original,'Initial pilot differs from the original experiment')
  const expected=expectedRows(pilotPlan)
  for(const band of [1,2]){
    const rows=pilot[band],required=[...expected[band].values()]
    assert.equal(rows.length,required.length,'Missing pilot rows')
    rows.forEach(({vs,...meta},i)=>{
      const {count,...wanted}=required[i]
      assert.deepEqual(meta,wanted,'Unexpected pilot strategy or stratum')
      assert.equal(vs.length,pilotPlan.bands[band].panel.length)
      pilotScore({vs})
      assert.equal(vs[0].reduce((s,k)=>s+k,0),count,'Incorrect number of pilot pairs')
    })
  }
}

export function assemblePilot(original,parts){
  const rows=[null,new Map(),new Map()]
  for(const task of pilotTasks(pilotPlan)){
    const part=parts[partKey(task)]
    assert.equal(part?.id,task.id,'Missing or incorrect pilot part '+partKey(task))
    const band=rows[task.band],key=rowKey(task)
    if(!band.has(key)){
      const {id,stage,k,plan}=task
      const vs=plan.panel.map(()=>Array(9).fill(0))
      band.set(key,stage===undefined?{id,vs}:{id,stage,k,vs})
    }
    merge(band.get(key),part)
  }
  const pilot=[original,...rows.slice(1).map(b=>[...b.values()])]
  checkPilot(pilot,original)
  return pilot
}

export function measurements(pilot){
  return pilot.flat().reduce((games,row)=>games+2*row.vs.flat().reduce((a,b)=>a+b,0),0)
}

const memo=new Map()
function probabilities(n){
  if(!memo.has(n))memo.set(n,distribution(n))
  return memo.get(n)
}

export function bandScores(rows){
  const scores=new Map(rows.map(row=>[rowKey(row),pilotScore(row)]))
  assert.equal(rows.length,scores.size,'Duplicate pilot result')
  function measured(key){
    assert.ok(scores.has(key),'Missing pilot result for '+key)
    return scores.get(key)
  }
  return id=>{
    if(scores.has(id))return scores.get(id)
    const n=masterIndex(id),stage=Math.floor(n/interval),fraction=n%interval
    const endpoint=s=>scores.get(s+'/0')??measured((s-1)+'/60')
    if(!fraction)return endpoint(stage)
    return probabilities(fraction).reduce((s,p,k)=>{
      const y=k===0?endpoint(stage):k===60?endpoint(nextStage[stage]):measured(stage+'/'+k)
      return s+p*y
    },0)
  }
}

// Approximate equally spaced measured scores, with fixed left and right
// bounds. The shortlist is just a proposal for independent confirmation.
export function selectBand(ids,score,size){
  const start=ids[0],end=ids.at(-1),a=score(start),b=score(end)
  assert.ok(a<b&&size>=2,'Band endpoints out of order')
  const others=ids.slice(1,-1).map(id=>({id,y:score(id)}))
    .filter(p=>p.y>a&&p.y<b).sort((p,q)=>p.y-q.y)
    .filter((p,i,all)=>!i||p.y>all[i-1].y)
  assert.ok(others.length>=size-2,'Insufficient distinct pilot scores')
  const chosen=[start]
  let i=0
  for(let j=1;j<size-1;j++){
    const target=a+(b-a)*j/(size-1)
    const distance=k=>Math.abs(target-others[k].y)
    const last=others.length-(size-1-j)
    while(i<last&&distance(i+1)<distance(i))i++
    chosen.push(others[i++].id)
  }
  return [...chosen,end]
}
