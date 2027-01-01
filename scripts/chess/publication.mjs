import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {profileStrength} from '../../lib/cpu/chessProfile.ts'
import {replaceFiles} from '../replaceFiles.mjs'
import {checkLevels,makePlan,planHash} from './plan.mjs'
import {certify} from './rating.mjs'
import {confirmedRounds,locked,readRounds,requireLatest} from './rounds.mjs'

const text=file=>readFileSync(file,'utf8').replaceAll('\r\n','\n')
const json=file=>JSON.parse(text(file))
const digest=s=>createHash('sha256').update(s).digest('hex')
const evidenceText=e=>JSON.stringify({round:e.round,plan:e.plan,pilot:e.pilot,
  tests:e.tests.map(t=>({...t,vs:t.vs.map(bins=>bins.join(' '))}))},null,1)+'\n'
const parseEvidence=s=>{
  const e=JSON.parse(s)
  return {...e,tests:e.tests.map(t=>({...t,vs:t.vs.map(bins=>bins.split(' ').map(Number))}))}
}
const orderText=levels=>`// Generated from confirmed matches by scripts/chess/league.mjs. Keep IDs stable.
export const chessOrder=[
${levels.map(id=>"  '"+id+"'").join(',\n')}
] as const
`
const fixedDigits=n=>n.toFixed(4)
function levelsText(evidence,results){
  const {levels}=evidence.plan
  const find=(type,pair)=>results.find(r=>r.type===type&&r.pair.join()===pair.join())
  const rows=levels.map((id,i)=>{
    const {level}=profileStrength(id)
    if(!i)return [1,id,level,'','','','']
    const pair=[levels[i-1],id],panel=find('panel',pair),direct=find('direct',pair)
    return [i+1,id,level,fixedDigits(panel.delta),panel.trials,fixedDigits((direct.delta+1)/2),direct.trials]
  })
  return ['level,id,category,panel_gain,panel_trials,direct_score_vs_previous,direct_trials',...rows.map(r=>r.join(','))].join('\n')+'\n'
}

// Retired strategies stay in the catalog so saved games can still use them.
export function nextCatalog(catalog,levels){
  return [...catalog,...levels.filter(id=>profileStrength(id).chessId&&!catalog.includes(id))]
}

export function readRelease(results,cpu){
  const source=text(join(results,'evidence.json'))
  return {source,evidence:parseEvidence(source),rounds:readRounds(results),csv:text(join(results,'levels.csv')),
    order:text(join(cpu,'chessOrder.ts')),catalog:json(join(cpu,'chessCatalog.json'))}
}

// Recompute the decision from the counts, and compare everything the game
// uses with the plan that was confirmed.
export function checkRelease({source,evidence,rounds,csv,order,catalog},current=makePlan){
  const {round,plan}=evidence
  checkLevels(plan.levels)
  assert.deepEqual(JSON.parse(JSON.stringify(current(plan.levels))),plan,'The CPUs changed after these matches')
  const results=certify(evidence)
  const entry=rounds[round-1]
  assert.ok(entry?.round===round&&entry.id===planHash(plan),'Unregistered round')
  assert.equal(entry.evidence,digest(source),'The published counts were edited')
  assert.equal(order,orderText(plan.levels),'The ranking differs from the confirmed plan')
  assert.equal(csv,levelsText(evidence,results),'levels.csv is out of date')
  assert.equal(new Set(catalog).size,catalog.length)
  for(const id of plan.levels)assert.ok(!profileStrength(id).chessId||catalog.includes(id),'Missing from the catalog: '+id)
  return results
}

export function publish(evidence,results,cpu,replace,current=makePlan){
  const outcome=certify(evidence)
  const source=evidenceText(evidence)
  // No other round may be reserved between reading and replacing the list.
  locked(results,()=>{
    requireLatest(results,evidence)
    const {levels}=evidence.plan,csv=levelsText(evidence,outcome),order=orderText(levels)
    const catalog=nextCatalog(json(join(cpu,'chessCatalog.json')),levels)
    const rounds=confirmedRounds(results,evidence.round,digest(source))
    // Apply the same checks as later, before any file changes.
    checkRelease({source,evidence,rounds:JSON.parse(rounds),csv,order,catalog},current)
    replaceFiles(results,[
      [join(results,'levels.csv'),csv],
      [join(cpu,'chessCatalog.json'),JSON.stringify(catalog,null,2)+'\n'],
      [join(cpu,'chessOrder.ts'),order],
      [join(results,'rounds.json'),rounds],
      // check compares the other files with this one, so replace it last.
      [join(results,'evidence.json'),source]
    ],replace)
  })
  return outcome
}
