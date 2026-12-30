import {levels,type Level} from '../cpu/level.ts'
import {validIndex} from '../common.ts'
import type {Finish} from '../results.ts'
import type {Entry} from '../player/identity.ts'

export type MemoryResult=Finish&{
  level:Level|'online'
  size:number
  pairs:number
  rival:number
  result:'win'|'loss'|'draw'
}
export const memoryPrefix='banbiyori-memory-v1-'

export function isMemoryResult(value:unknown):value is MemoryResult{
  if(!value||typeof value!=='object'||Object.keys(value).length!==7)return false
  const r=value as MemoryResult
  if(typeof r.id!=='string'||!/^[0-9a-f]{32}$/.test(r.id)||!Number.isSafeInteger(r.at)||r.at<=0||
    r.at>8640000000000000||![12,24,52].includes(r.size)||!validIndex(r.pairs,27)||!validIndex(r.rival,27))return false
  if(r.level==='online'?r.size!==24:!levels.includes(r.level))return false
  const total=r.pairs+r.rival
  // Only a resignation can finish a game before all pairs are collected.
  if(total<r.size/2)return r.level==='online'&&(r.result==='win'||r.result==='loss')
  return total===r.size/2&&r.result===(r.pairs>r.rival?'win':r.pairs===r.rival?'draw':'loss')
}

export function parseMemory(raw:unknown){
  if(typeof raw!=='string'||!raw||raw.length>384)return
  try{
    const row:unknown=JSON.parse(raw)
    if(isMemoryResult(row))return row
  }catch{}
}

export function validMemoryEntry(e:Entry){
  const row=e.revision===0&&parseMemory(e.value)
  return !!row&&e.key===memoryPrefix+row.id
}
