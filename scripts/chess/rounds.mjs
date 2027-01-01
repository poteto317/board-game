import assert from 'node:assert/strict'
import {closeSync,existsSync,openSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {planHash} from './plan.mjs'

export const readRounds=dir=>existsSync(join(dir,'rounds.json'))?JSON.parse(readFileSync(join(dir,'rounds.json'),'utf8')):[]

const roundsText=rounds=>JSON.stringify(rounds,null,1)+'\n'

// A confirmed round keeps the hash of its published counts.
export const confirmedRounds=(dir,round,evidence)=>
  roundsText(readRounds(dir).map(r=>r.round===round?{...r,evidence}:r))

export function locked(dir,action){
  const lock=join(dir,'rounds.lock')
  let handle
  try{handle=openSync(lock,'wx')}
  catch(cause){
    if(cause.code==='EEXIST')throw Error('Another command is updating the rounds: '+lock,{cause})
    throw cause
  }
  try{return action()}
  finally{closeSync(handle);rmSync(lock)}
}

// Reserve the round before any confirmation game. The same plan keeps its
// round, and anything else must use a new one with a stricter threshold.
export function reserveRound(dir,plan){
  return locked(dir,()=>{
    const rounds=readRounds(dir),last=rounds.at(-1),id=planHash(plan)
    if(last?.id===id)return last.round
    assert.ok(!rounds.some(r=>r.id===id),'This plan was already replaced by a later one')
    const round=rounds.length+1
    const path=join(dir,'rounds.json')
    writeFileSync(path+'.tmp',roundsText([...rounds,{round,id,plan}]))
    renameSync(path+'.tmp',path)
    return round
  })
}
export function requireLatest(dir,{round,plan}){
  const last=readRounds(dir).at(-1)
  assert.ok(last&&last.round===round&&last.id===planHash(plan),'This work does not belong to the latest round')
  return last
}
