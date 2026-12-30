import {levels,type Level} from '../cpu/level.ts'
import {validIndex} from '../common.ts'
import type {Finish} from '../results.ts'
import type {Entry} from '../player/identity.ts'

export type SpeedResult=Finish&{
  level:Level|'online';left:number;rival:number;result:'win'|'loss'|'draw'
}
export const speedPrefix='banbiyori-speed-v1-'

export function isSpeedResult(v:unknown):v is SpeedResult{
  if(!v||typeof v!=='object'||Object.keys(v).length!==6)return false
  const r=v as SpeedResult
  if(typeof r.id!=='string'||!/^[0-9a-f]{32}$/.test(r.id)||!Number.isSafeInteger(r.at)||r.at<=0||
     r.at>8640000000000000||r.level!=='online'&&!levels.includes(r.level)||
     !validIndex(r.left,26)||!validIndex(r.rival,26))return false
  // Only a player in an online match may concede while both still hold cards.
  if(r.left&&r.rival)return r.level==='online'&&(r.result==='win'||r.result==='loss')
  return r.result===(r.left?'loss':r.rival?'win':'draw')
}

export function parseSpeed(raw:string|null){
  if(!raw||raw.length>384)return
  try{
    const r:unknown=JSON.parse(raw)
    if(isSpeedResult(r))return r
  }catch{}
}

export function validSpeedEntry(e:Entry){
  const r=e.revision===0&&parseSpeed(e.value)
  return !!r&&e.key===speedPrefix+r.id
}
