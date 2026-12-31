import type {Level,Strength} from './level.ts'
import {profileRate,profileStrength,masterIndex} from './reversiProfile.ts'
import {reversiOrder} from './reversiOrder.ts'
import catalog from './reversiCatalog.json' with {type:'json'}

const order:readonly string[]=reversiOrder

export function reversiAt(n:number,ranking=order){
  if(!Number.isInteger(n)||n<1||n>ranking.length)throw RangeError('Invalid Reversi level')
  return profileStrength(ranking[n-1])
}

export function reversiRank(cpu:Partial<Strength>,ranking=order){
  const id=cpu.reversiId??cpu.level
  const index=id?ranking.indexOf(id):-1
  if(index>=0)return index+1
  if(cpu.reversiId&&isProfile(cpu.reversiId,cpu.level))return null
  throw RangeError('Unknown Reversi strategy')
}

export function reversiName(cpu:Partial<Strength>){
  const rank=reversiRank(cpu)
  return rank===null?'旧CPU #'+(catalog.indexOf(cpu.reversiId!)+1):'Lv.'+rank
}

// Retired strategies stay in the results and can still play saved games.
export function historyProfiles(played:ReadonlySet<string|undefined>){
  return [...new Set([...order,...catalog])].filter(id=>played.has(id)).map(profileStrength)
}

export function isProfile(id:unknown,level:unknown):id is string{
  if(typeof id!=='string'||!catalog.includes(id))return false
  const profile=profileStrength(id)
  return profile.reversiId===id&&profile.level===level
}

export function tuning(id:string,level:Level){
  if(!isProfile(id,level))throw RangeError('Unknown Reversi strategy')
  return id.startsWith('v2-')?{master:masterIndex(id)}:{rate:profileRate(id)}
}
