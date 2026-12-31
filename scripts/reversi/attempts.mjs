import assert from 'node:assert/strict'
import {existsSync,openSync,closeSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {continuePublished,freezeLadder,validateLadder} from './confirmation.mjs'

// There is one active proposal for this experiment, regardless of where
// pilot data and worker checkpoints live. The snapshot contains the chain
// of earlier proposals. It never adds their rejected IDs to the catalog.
const pending=new URL('./pending.json',import.meta.url)
const lock=new URL('./pending.lock',import.meta.url)

function sameProposal(data,registered){
  assert.equal(data.plan.round,registered.plan.round,'Unregistered or superseded proposal. Run freeze again.')
  for(const key of ['plan','experiment','releasedRounds','pilot','pilotHistory']){
    assert.deepEqual(data[key],registered[key],'Changed frozen proposal: '+key)
  }
}

function latest(base){
  if(!existsSync(pending))return base
  const registered=JSON.parse(readFileSync(pending,'utf8'))
  // A completed release can survive interruption before the draft is removed.
  if(registered.plan.round===base.plan.round){
    sameProposal(registered,base)
    return base
  }
  continuePublished(registered,base)
  validateLadder(registered)
  return registered
}

export function requireProposal(data,base){
  sameProposal(data,latest(base))
}

// Hold the lock only during a short freeze or publication, never for the
// games themselves. Re-read the base in the critical section.
export function withLedger(update){
  const fd=openSync(lock,'wx')
  try{return update()}
  finally{closeSync(fd);rmSync(lock)}
}

export function reserve(base,local,sample,order){
  const registered=latest(base)
  let previous=registered
  if(local&&local.plan.round>=registered.plan.round){
    sameProposal(local,registered)
    previous=local
  }
  const next=freezeLadder(sample,order,previous,base)
  if(next.plan.round>registered.plan.round){
    const stage=new URL('./pending.json.tmp',import.meta.url)
    writeFileSync(stage,JSON.stringify(next)+'\n')
    renameSync(stage,pending)
  }
  return next
}

export function clearProposal(){
  rmSync(pending,{force:true})
}
