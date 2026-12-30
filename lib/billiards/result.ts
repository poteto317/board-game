import {levels,type Level} from '../cpu/level.ts'
import {validIndex} from '../common.ts'
import type {Finish} from '../results.ts'
import type {Entry} from '../player/identity.ts'

export type BilliardsResult=Finish&{
  level:Level|'online'
  potted:number
  rival:number
  result:'win'|'loss'
}
export const billiardsPrefix='banbiyori-billiards-v1-'

export function isBilliardsResult(value:unknown):value is BilliardsResult{
  if(!value||typeof value!=='object'||Object.keys(value).length!==6)return false
  const r=value as BilliardsResult
  return typeof r.id==='string'&&/^[0-9a-f]{32}$/.test(r.id)&&Number.isSafeInteger(r.at)&&r.at>0&&
    r.at<=8640000000000000&&(r.level==='online'||levels.includes(r.level))&&
    validIndex(r.potted,8)&&validIndex(r.rival,8)&&(r.result==='win'||r.result==='loss')
}

export function parseBilliards(raw:unknown){
  if(typeof raw!=='string'||!raw||raw.length>256)return
  try{
    const row:unknown=JSON.parse(raw)
    if(isBilliardsResult(row))return row
  }catch{}
}

export function validBilliardsEntry(e:Entry){
  const row=e.revision===0&&parseBilliards(e.value)
  return !!row&&e.key===billiardsPrefix+row.id
}
