import {levels,type Level} from '../cpu/level.ts'
import type {Entry} from '../player/identity.ts'
import type {Finish} from '../results.ts'
import {winning} from './match.ts'

export type HockeyResult=Finish&{level:Level|'online';blue:number;red:number}
export const hockeyPrefix='banbiyori-hockey-v1-'

export function valid(r:HockeyResult){
  return !!r&&typeof r.id==='string'&&/^[a-f0-9]{32}$/.test(r.id)&&
    Number.isSafeInteger(r.at)&&r.at>0&&r.at<=8640000000000000&&(r.level==='online'||levels.includes(r.level))&&
    Number.isInteger(r.blue)&&Number.isInteger(r.red)&&Math.min(r.blue,r.red)>=0&&
    Math.max(r.blue,r.red)===winning&&r.blue!==r.red&&
    Object.keys(r).every(k=>['id','at','level','blue','red'].includes(k))
}

export function parse(raw:string|null){
  if(!raw||raw.length>512)return
  try{
    const r:HockeyResult=JSON.parse(raw)
    if(valid(r))return r
  }catch{}
}

export function validHockeyEntry(e:Entry){
  if(e.revision!==0||typeof e.value!=='string')return false
  const r=parse(e.value)
  return !!r&&e.key===hockeyPrefix+r.id
}
export function sameResult(a:HockeyResult|undefined,b:HockeyResult){
  return !!a&&a.id===b.id&&a.at===b.at&&a.level===b.level&&a.blue===b.blue&&a.red===b.red
}
