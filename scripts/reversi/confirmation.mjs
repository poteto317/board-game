import assert from 'node:assert/strict'
import {pilotPlan} from './pilot.mjs'
import {championReport,drawOpponent,report} from './rating.mjs'
import {advance,bandAt,continuePublished,legacy,verifyHistory} from './roster.mjs'

export {continuePublished} from './roster.mjs'

// A trial key identifies a comparison, never a display number. Retain it
// while the same ordered pair remains adjacent in the same band. A dropped
// or reversed pair must start a new test at the new round's stricter level.
function definition(plan,index){
  const crown=index===99
  const pair=crown?[plan.order.at(-1),'hard']:plan.order.slice(index,index+2)
  const band=crown?null:bandAt(index)
  const kind=crown?'crown':'compare'
  let round=plan.round
  while(round>3){
    const before=plan.previous[round-2]
    const j=before.indexOf(pair[0])
    if(crown?j!==99:j<0||before[j+1]!==pair[1]||bandAt(j)!==band)break
    round--
  }
  const key=[pilotPlan.seed,kind,round,band,...pair].join('/')
  return {kind,pair,band,round,key}
}

export function freezeLadder(sample,order,previous=legacy,base=legacy){
  continuePublished(previous,base)
  if(previous.plan.round>2)validateLadder(previous)
  const data=advance(sample,order,previous,base)
  if(data===previous)return previous
  const fresh=i=>{
    const meta=definition(data.plan,i)
    if(meta.round<data.plan.round){
      const prior=i===99?previous.crown:previous.edges[previous.plan.order.indexOf(meta.pair[0])]
      assert.equal(prior.key,meta.key)
      return structuredClone(prior)
    }
    const vs=i===99?[Array(9).fill(0)]:pilotPlan.bands[meta.band].panel.map(()=>Array(81).fill(0))
    return {...meta,vs}
  }
  return {...data,edges:Array.from({length:99},(_,i)=>fresh(i)),crown:fresh(99)}
}

export function validateLadder(data,complete=false){
  verifyHistory(data)
  const {edges,plan,crown}=data
  assert.equal(edges.length,99)
  for(const [i,{vs,...meta}] of [...edges,crown].entries()){
    assert.deepEqual(meta,definition(plan,i),'Unexpected comparison at '+i)
    if(i===99){
      const r=championReport(crown)
      if(complete)assert.ok(r.pass,'Unconfirmed champion vs hard')
      continue
    }
    const {trials,pass}=report(edges[i])
    if(complete)assert.ok(pass,'Unconfirmed rank '+(i+2))
    const totals=pilotPlan.bands[meta.band].panel.map(()=>0)
    for(let n=0;n<trials;n++)totals[drawOpponent(meta.key,n,totals.length)]++
    assert.deepEqual(vs.map(row=>row.reduce((s,k)=>s+k,0)),totals,'Opponent draws disagree at '+(i+2))
  }
}

export function standings(data){
  const reports=data.edges.map(report)
  const crown=championReport(data.crown)
  return {
    passed:reports.filter(r=>r.pass).length,
    games:reports.reduce((s,r)=>s+r.games,0),
    pending:reports.flatMap((r,i)=>r.pass?[]:[i+2]),
    crown
  }
}
