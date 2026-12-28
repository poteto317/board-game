import {levels,type Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {Entry} from '../player/identity.ts'
import type {Finish} from '../results.ts'
import {chips,validCount,validVariant,type Variant} from './model.ts'

export type PokerResult=Finish&{
  mode:'cpu'|'online';variant:Variant;count:number;level:Level;delta:number;bots?:number
}
export const resultPrefix='banbiyori-poker-v1-result-'
function valid(data:unknown):data is PokerResult{
  const r=data as PokerResult
  return !!r&&typeof r.id==='string'&&/^[0-9a-f]{32}$/.test(r.id)&&Number.isSafeInteger(r.at)&&
    r.at>0&&r.at<=8640000000000000&&(r.mode==='cpu'||r.mode==='online')&&
    validVariant(r.variant)&&validCount(r.count)&&levels.includes(r.level)&&
    // No opponent can cover more than the winner's stake. An unmatched
    // excess is returned, so at most half the table's chips can be lost.
    Number.isInteger(r.delta)&&r.delta<=(r.count-1)*chips&&r.delta>=-r.count*chips/2&&
    (r.bots===undefined||r.mode==='online'&&Number.isInteger(r.bots)&&r.bots>=0&&r.bots<=r.count-2)&&
    Object.keys(r).every(k=>['id','at','mode','variant','count','level','delta','bots'].includes(k))
}
export function validPokerEntry(e:Entry){
  if(e.revision!==0||typeof e.value!=='string'||e.value.length>512)return false
  try{
    const r=JSON.parse(e.value)
    return valid(r)&&e.key===resultPrefix+r.id
  }catch{return false}
}
export function recordResult(r:PokerResult){
  const book=activeBook()
  if(!book)return true
  if(!valid(r))return false
  const key=resultPrefix+r.id
  return !!book.read(key)||book.write(key,JSON.stringify(r))
}
export function readResults():PokerResult[]{
  const book=activeBook()
  if(!book)return []
  const results=new Map<string,PokerResult>()
  for(const raw of book.values(resultPrefix)){
    if(!raw)continue
    try{
      const r=JSON.parse(raw)
      if(valid(r)&&book.read(resultPrefix+r.id)===raw)results.set(r.id,r)
    }catch{}
  }
  return [...results.values()].sort((a,b)=>b.at-a.at)
}

export function summary(rows:PokerResult[],level?:Level){
  const all=rows.filter(r=>!level||r.level===level)
  const played=all.length,wins=all.filter(r=>r.delta>0).length,draws=all.filter(r=>!r.delta).length
  return {played,wins,draws,losses:played-wins-draws,rate:played!==draws?wins/(played-draws):null}
}
