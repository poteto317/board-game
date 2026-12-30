import {levels,type Level} from '../cpu/level.ts'
import type {Finish} from '../results.ts'
import type {Entry} from '../player/identity.ts'

export type BowlingResult=Finish&{
  level:Level|'online'
  score:number
  rival:number
  result:'win'|'loss'|'draw'
  resigned:boolean
}
export const bowlingPrefix='banbiyori-bowling-v1-'

const points=(n:unknown)=>Number.isInteger(n)&&(n as number)>=0&&(n as number)<=300
const byScore=(score:number,rival:number)=>score>rival?'win':score<rival?'loss':'draw'

export function isBowlingResult(value:unknown):value is BowlingResult{
  if(!value||typeof value!=='object'||Object.keys(value).length!==7)return false
  const r=value as BowlingResult
  if(typeof r.id!=='string'||!/^[0-9a-f]{32}$/.test(r.id)||!Number.isSafeInteger(r.at)||r.at<=0||
    r.at>8640000000000000||!points(r.score)||!points(r.rival)||
    r.level!=='online'&&!levels.includes(r.level))return false
  // Only a resignation, which needs two people online, can contradict the score.
  if(r.resigned===true)return r.level==='online'&&(r.result==='win'||r.result==='loss')
  return r.resigned===false&&r.result===byScore(r.score,r.rival)
}

export function parseBowling(raw:unknown){
  if(typeof raw!=='string'||!raw||raw.length>256)return
  try{
    const row:unknown=JSON.parse(raw)
    if(isBowlingResult(row))return row
  }catch{}
}

export function validBowlingEntry(e:Entry){
  const row=e.revision===0&&parseBowling(e.value)
  return !!row&&e.key===bowlingPrefix+row.id
}
