import {contrast} from './sampling.mjs'
import {bandScores} from './pilot.mjs'
import {bandAt} from './roster.mjs'
import {validateLadder} from './confirmation.mjs'
import assert from 'node:assert/strict'
import {candidates,experiment,pilotTrials} from './experiment.mjs'
import {certify,pilotScore,report} from './rating.mjs'

// Measurements describe the order that shipped at the time, even if a
// later release moves a strategy or retires it from the selection screen.
export function publishedOrder({plan,releasedRounds=[]},round){
  assert.ok(Number.isSafeInteger(round)&&round>0)
  if(round===plan.round)return plan.order
  assert.ok(round<plan.round&&releasedRounds.includes(round),'Unpublished round')
  return plan.previous[round-1]
}

// Rebuild the append-only catalog from the recorded releases. Earlier
// experiments that never shipped cannot add IDs to saved games.
export function releaseCatalog({plan,releasedRounds=[]}){
  const ids=new Set()
  let last=0
  for(const r of releasedRounds){
    assert.ok(Number.isSafeInteger(r)&&r>last&&r<plan.round,'Invalid release history')
    for(const id of publishedOrder({plan,releasedRounds},r))ids.add(id)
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

// The ordered pair and seed determine both ordinary games. Reordered pairs
// have a different stream. Unchanged pairs must retain both original scores.
export function checkMatchups(direct,previous){
  const old=new Map(previous.order.map((id,i)=>[id,i]))
  for(const [i,id] of direct.order.entries()){
    const a=old.get(id)
    if(a===undefined)continue
    for(let j=i+1;j<direct.order.length;j++){
      const b=old.get(direct.order[j])
      if(b!==undefined&&a<b)assert.deepEqual(direct.matrix[i][j],previous.matrix[a][b],
        'Changed published matchup '+id+' vs '+direct.order[j])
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
export function legacyPublication(data,direct){
  assert.deepEqual(data.experiment,experiment)
  const {plan,pilot,edges}=data
  for(const key of Object.keys(experiment))assert.deepEqual(plan[key],experiment[key])
  verifyPilot(pilot)
  verifyDirect(plan.order,direct)
  const order=certify(plan,pilot,edges,data.pilotHistory)
  return {source:orderSource(order),csv:spreadsheet(data,direct.matrix),catalog:releaseCatalog(data)}
}

function orderSource(order){
  const lines=[]
  for(let i=0;i<order.length;i+=8)lines.push('  '+order.slice(i,i+8).map(id=>"'"+id+"'").join(','))
  return '// Generated from confirmed matches by scripts/reversi/league.mjs. Keep IDs stable.\n'+
    'export const reversiOrder=[\n'+lines.join(',\n')+'\n] as const\n'
}

// Each score is only comparable within its own panel. Boundary strategies
// have two independent pilot scores. Direct records use unconditioned games.
function ladderSheet({plan,pilot,edges},matrix){
  const header=['level','strategy','pilot_low','pilot_middle','pilot_high','direct_wins','direct_draws','direct_losses',
    'previous_level','confirmation_games','panel','mass','conditional_gain','score_gain','improved_opponents',
    'log_e','min_log_e','required_log_e','round']
  const scores=pilot.map(bandScores)
  const rows=plan.order.map((id,i)=>{
    const pilotCells=scores.map((score,b)=>{
      const selected=(i>0&&bandAt(i-1)===b)||(i<99&&bandAt(i)===b)
      return selected?score(id).toFixed(9):''
    })
    const row=[i+1,id,...pilotCells,...wdl(scoreLine(matrix[i]))]
    if(!i)return row.concat(Array(header.length-row.length).fill(''))
    const edge=edges[i-1],r=report(edge)
    const {mass}=contrast(...edge.pair)
    return [...row,i,r.games,edge.band+1,mass.toFixed(12),r.delta.toFixed(12),(mass*r.delta).toFixed(12),
      r.improved,r.logE.toFixed(6),r.minLogE.toFixed(6),Math.log(r.threshold).toFixed(6),edge.round]
  })
  return [header,...rows].map(row=>row.join(',')).join('\n')+'\n'
}

export function publication(data,direct){
  validateLadder(data,true)
  verifyDirect(data.plan.order,direct)
  return {source:orderSource(data.plan.order),catalog:releaseCatalog(data),csv:ladderSheet(data,direct.matrix)}
}

// One measurement or matchup row per line keeps diffs inspectable without
// expanding every individual histogram entry into a separate line.
export function formatResults(data){
  const list=(xs,encode=JSON.stringify)=>xs.length?'[\n'+xs.map(x=>'  '+encode(x)).join(',\n')+'\n]':'[]'
  const pilot=groups=>groups===null?'null':list(groups,rows=>list(rows))
  const field=(name,value)=>{
    if(name==='edges'||name==='matrix'||name==='games')return list(value)
    if(name==='pilot')return pilot(value)
    if(name==='pilotHistory')return list(value,pilot)
    if(name==='plan')return JSON.stringify(value,null,2)
    return JSON.stringify(value)
  }
  return '{'+Object.entries(data).map(([k,v])=>JSON.stringify(k)+':'+field(k,v)).join(',\n')+'}\n'
}
