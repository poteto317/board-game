import assert from 'node:assert/strict'
import {candidates,experiment,pilotTrials} from './experiment.mjs'
import {certify,pilotScore,report} from './rating.mjs'

// Rebuild the append-only catalog from the recorded releases. Earlier
// experiments that never shipped cannot add IDs to saved games.
export function releaseCatalog({plan,releasedRounds=[]}){
  const ids=new Set()
  let last=0
  for(const r of releasedRounds){
    assert.ok(Number.isSafeInteger(r)&&r>last&&r<plan.round,'Invalid release history')
    for(const id of plan.previous[r-1])ids.add(id)
    last=r
  }
  for(const id of plan.order)ids.add(id)
  return [...ids]
}

export function checkCatalog(data,catalog){
  assert.deepEqual(catalog,releaseCatalog(data),'Catalog differs from published IDs')
}

export function verifyDirect(order,direct){
  assert.deepEqual(direct.order,order)
  const {matrix}=direct
  assert.equal(matrix.length,order.length)
  for(const [i,row] of matrix.entries()){
    assert.equal(row.length,order.length)
    for(const [j,scores] of row.entries()){
      if(i===j){assert.equal(scores,null);continue}
      assert.ok(Array.isArray(scores)&&scores.length===2&&scores.every(s=>[0,1,2].includes(s)))
      assert.deepEqual(scores,matrix[j][i].toReversed().map(v=>2-v))
    }
  }
}

export function scoreLine(row){
  const totals=[0,0,0]
  for(const pair of row)if(pair)for(const score of pair)totals[score]++
  const [loss,draw,win]=totals
  return {win,draw,loss}
}

function verifyPilot(pilot){
  assert.deepEqual(pilot.map(p=>p.id),candidates())
  for(const row of pilot){
    pilotScore(row)
    const expected=pilotTrials(row.id)
    for(const bins of row.vs)assert.equal(bins.reduce((a,b)=>a+b,0),expected)
  }
}

const wdl=record=>[record.win,record.draw,record.loss]
function spreadsheet(data,matrix){
  const header=['level','strategy','pilot_games','pilot_score','direct_wins','direct_draws','direct_losses',
    'previous_level','confirmation_games','lower_wins','lower_draws','lower_losses','upper_wins','upper_draws',
    'upper_losses','score_gain','improved_opponents','log_e','min_log_e','required_log_e','round']
  const rows=data.plan.order.map((id,i)=>{
    const pilot=data.pilot.find(row=>row.id===id)
    const games=pilot.vs.flat().reduce((s,n)=>s+2*n,0)
    const row=[i+1,id,games,pilotScore(pilot).toFixed(7),...wdl(scoreLine(matrix[i]))]
    if(i===0)return row.concat(Array(header.length-row.length).fill(''))
    const edge=data.edges[i-1],r=report(edge)
    return [...row,i,r.games,...wdl(r.lower),...wdl(r.upper),r.delta.toFixed(9),r.improved,
      r.logE.toFixed(6),r.minLogE.toFixed(6),Math.log(r.threshold).toFixed(6),edge.round]
  })
  return [header,...rows].map(row=>row.join(',')).join('\n')+'\n'
}

// Generate both outputs only after all of the frozen experiment is validated.
export function publication(data,direct){
  assert.deepEqual(data.experiment,experiment)
  const {plan,pilot,edges}=data
  for(const key of Object.keys(experiment))assert.deepEqual(plan[key],experiment[key])
  verifyPilot(pilot)
  verifyDirect(plan.order,direct)
  const order=certify(plan,pilot,edges,data.pilotHistory)
  const lines=[]
  for(let i=0;i<order.length;i+=8)lines.push('  '+order.slice(i,i+8).map(id=>"'"+id+"'").join(','))
  const source='// Generated from confirmed matches by scripts/reversi/league.mjs. Keep IDs stable.\n'+
    'export const reversiOrder=[\n'+lines.join(',\n')+'\n] as const\n'
  return {source,csv:spreadsheet(data,direct.matrix),catalog:releaseCatalog(data)}
}
