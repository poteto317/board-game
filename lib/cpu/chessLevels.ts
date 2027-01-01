import type {Level,Strength} from './level.ts'
import {profileIndex,profileStrength} from './chessProfile.ts'
import {chessOrder} from './chessOrder.ts'
import catalog from './chessCatalog.json' with {type:'json'}

const order:readonly string[]=chessOrder,published:readonly string[]=catalog

export function chessAt(n:number,ranking=order){
  if(!Number.isInteger(n)||n<1||n>ranking.length)throw RangeError('Invalid chess level')
  return profileStrength(ranking[n-1])
}

// A strategy that has left the ranking can still finish its saved games.
export function chessRank(cpu:Partial<Strength>,ranking=order,known=published){
  const index=ranking.indexOf(cpu.chessId??cpu.level??'')
  if(index>=0)return index+1
  if(cpu.chessId&&isChessProfile(cpu.chessId,cpu.level,known))return null
  throw RangeError('Unknown chess strategy')
}

export function chessName(cpu:Partial<Strength>,ranking=order,known=published){
  const rank=chessRank(cpu,ranking,known)
  return rank===null?'旧CPU #'+(known.indexOf(cpu.chessId!)+1):'Lv.'+rank
}

export function chessHistory(played:ReadonlySet<string|undefined>){
  return [...new Set([...order,...published])].filter(id=>played.has(id)).map(profileStrength)
}

export function isChessProfile(id:unknown,level:unknown,known=published):id is string{
  return typeof id==='string'&&known.includes(id)&&profileStrength(id).level===level
}

export function chessPolicy(id:string,level:Level){
  if(!isChessProfile(id,level))throw RangeError('Unknown chess strategy')
  return profileIndex(id)
}
