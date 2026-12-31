import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {profileStrength} from '../../lib/cpu/reversiProfile.ts'
import {pilotPlan,checkPilot,bandScores} from './pilot.mjs'

// The v1 pilot, prior rounds and first public catalog are inputs. Neither
// the generated order nor the app's current catalog is a source of truth.
const text=readFileSync(new URL('./legacy/evidence.json',import.meta.url),'utf8').replaceAll('\r\n','\n')
assert.equal(createHash('sha256').update(text).digest('hex'),
  '9e494a0295e8643ebd9aadbdac1b17c878d4bf295e00e1464b33f54183c48a3b','Old evidence changed')
export const legacy=JSON.parse(text)
const baseline=[...legacy.plan.previous,legacy.plan.order]
export const bandAt=i=>i<34?0:i<69?1:2

export function verifyOrder(pilot,order){
  checkPilot(pilot,legacy.pilot)
  assert.equal(order.length,100)
  assert.equal(new Set(order).size,100,'Duplicate strategy')
  for(const [b,offset] of [0,34,69].entries()){
    const {from,to,size}=pilotPlan.bands[b]
    const group=order.slice(offset,offset+size)
    assert.equal(group[0],from)
    if(b!==2)assert.equal(group.at(-1),to)
    const score=bandScores(pilot[b])
    let last=-1
    for(const id of group){
      profileStrength(id)
      const value=score(id)
      assert.ok(value>last,'Pilot scores out of order in band '+b+' at '+id)
      last=value
    }
  }
}

// A null history entry shares the *following* pilot. If a remeasurement
// replaces it, the earlier frozen order keeps its own original observations.
export function history({plan,pilot,pilotHistory}){
  const rows=[pilot]
  assert.equal(pilotHistory.length,plan.round-3,'Missing pilot history')
  for(let i=pilotHistory.length-1;i>=0;i--)rows.unshift(pilotHistory[i]??rows[0])
  return rows
}

export function verifyHistory(data){
  const {plan,experiment,releasedRounds}=data
  assert.deepEqual(experiment,pilotPlan)
  assert.equal(plan.seed,pilotPlan.seed)
  assert.deepEqual(plan.limits,pilotPlan.limits)
  assert.ok(Number.isSafeInteger(plan.round)&&plan.round>=3&&plan.previous.length===plan.round-1)
  assert.deepEqual(plan.previous.slice(0,2),baseline,'Missing original trial history')
  assert.equal(releasedRounds[0],2,'Missing original catalog')
  for(const [i,r] of releasedRounds.entries()){
    assert.ok(Number.isSafeInteger(r)&&r>(releasedRounds[i-1]??0)&&r<plan.round,'Invalid published rounds')
  }
  const orders=[...plan.previous.slice(2),plan.order]
  history(data).forEach((rows,i)=>verifyOrder(rows,orders[i]))
}

export function continuePublished(data,base){
  const r=base.plan.round
  if(r===2)assert.deepEqual(base,legacy)
  else verifyHistory(base)
  if(data.plan.round===r){
    assert.deepEqual(data,base,'Different evidence for a published round')
    return
  }
  assert.ok(data.plan.round>r,'Cannot rewind a published experiment')
  assert.deepEqual(data.plan.previous.slice(0,r),[...base.plan.previous,base.plan.order],
    'Missing published trial history')
  assert.deepEqual(data.releasedRounds,[...base.releasedRounds??[],r],'Changed published catalog')
  if(r>2){
    assert.deepEqual(history(data).slice(0,r-2),history(base),'Missing published pilot history')
    // A confirmed pair receives no more trials while it remains adjacent.
    // Its position may shift, but the original results must not change.
    const published=new Map([...base.edges,base.crown].map(edge=>[edge.key,edge.vs]))
    for(const {key,vs} of [...data.edges,data.crown]){
      if(published.has(key))assert.deepEqual(vs,published.get(key),'Changed published comparison '+key)
    }
  }
}

export function advance({experiment,pilot},order,previous,base){
  assert.deepEqual(experiment,pilotPlan)
  verifyOrder(pilot,order)
  const {plan}=previous
  const same=isDeepStrictEqual(pilot,previous.pilot)
  if(same&&isDeepStrictEqual(order,plan.order))return previous
  const next={order,seed:experiment.seed,limits:experiment.limits,
    previous:[...plan.previous,plan.order],round:plan.round+1}
  const pilotHistory=plan.round===2?[]:[...previous.pilotHistory,same?null:previous.pilot]
  const releasedRounds=[...base.releasedRounds??[],base.plan.round]
  return {experiment,pilot,plan:next,pilotHistory,releasedRounds}
}
