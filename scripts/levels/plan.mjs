import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'

// The original three CPUs keep these places unless a game says otherwise.
const original={1:'easy',4:'normal',7:'hard'}
export const categories=['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard']

export const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
export const planHash=plan=>hash(plan)

export function checkPanels({bands,index}){
  for(const {panel} of bands){
    assert.equal(panel.length,8)
    assert.equal(new Set(panel).size,8,'An opponent appears twice')
    panel.forEach(index)
  }
}

export function checkLevels(setup,levels){
  assert.equal(levels.length,10)
  assert.equal(new Set(levels).size,10,'A strategy appears twice')
  for(const [n,id] of Object.entries(setup.fixed??original))assert.equal(levels[n-1],id,'Level '+n+' must stay '+id)
  levels.forEach((id,i)=>assert.equal(setup.strength(id).level,categories[i],'Category of level '+(i+1)))
  for(const id of setup.retired??[])assert.ok(!levels.includes(id),id+' has left the ranking')
  checkPanels(setup)
}

// "extra" holds the other conditions of a game, such as its board sizes.
// The order of these fields is part of the published hashes.
export function makePlan(setup,levels){
  checkLevels(setup,levels)
  const {bands,limits,interval,stages,fingerprint,extra}=setup
  return {levels,bands,limits,interval,stages,behaviour:fingerprint(),...extra}
}

// Pilot games only depend on the CPUs and opponents, not on any ranking.
export function pilotSetting(setup){
  checkPanels(setup)
  const {bands,limits,stages,fingerprint,extra}=setup
  return hash({behaviour:fingerprint(),stages,bands,limits,...extra})
}
