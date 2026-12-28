import {levels,type Level} from '../cpu/level.ts'
import type {Finish} from '../results.ts'
import {chips,validCount,validVariant,type Variant} from './model.ts'

export type PokerResult=Finish&{
  mode:'cpu'|'online';variant:Variant;count:number;level:Level;delta:number;bots?:number
}
export function validResult(data:unknown):data is PokerResult{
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

export function sameResult(a:PokerResult,b:PokerResult){
  return a.id===b.id&&a.at===b.at&&a.mode===b.mode&&a.variant===b.variant&&a.count===b.count&&
    a.level===b.level&&a.delta===b.delta&&a.bots===b.bots
}
