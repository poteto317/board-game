import {other,type Side} from '../common.ts'
import {activeBook} from '../player/book.ts'
import type {Finish,Mode,Summary} from '../results.ts'
import {left,type Board} from './match.ts'
import {isSpeedResult,parseSpeed,speedPrefix,type SpeedResult} from './result.ts'
export type {SpeedResult} from './result.ts'

export function resultFor(b:Board,seat:Side,level:SpeedResult['level'],finish:Finish):SpeedResult{
  if(b.winner===null)throw new Error('試合が終わっていません')
  return {id:finish.id,at:finish.at,level,left:left(b,seat),rival:left(b,other(seat)),
    result:b.winner==='draw'?'draw':b.winner===seat?'win':'loss'}
}

export function speedSaveStatus(row:SpeedResult){
  const book=activeBook(),key=speedPrefix+row.id
  const stored=parseSpeed(book?.read(key)??null)
  if(!book||!stored||book.hasConflict(key)||Object.entries(row).some(([k,v])=>stored[k as keyof SpeedResult]!==v))return 'failed'
  if(!book.changed(key))return 'saved'
  return book.state.sync==='retry'?'retry':'saving'
}

export function saveSpeed(row:SpeedResult){
  const book=activeBook()
  if(!book||!isSpeedResult(row))return false
  const key=speedPrefix+row.id
  if(book.hasConflict(key))return false
  if(book.read(key)===null)return book.write(key,JSON.stringify(row))
  return speedSaveStatus(row)!=='failed'
}

export function readSpeed(mode?:Mode){
  const book=activeBook()
  if(!book)return []
  const rows=new Map<string,SpeedResult>()
  for(const raw of book.values(speedPrefix)){
    const r=parseSpeed(raw)
    if(r&&(!mode||mode===(r.level==='online'?'online':'cpu'))&&book.read(speedPrefix+r.id)===raw)rows.set(r.id,r)
  }
  return [...rows.values()].sort((a,b)=>b.at-a.at)
}

export function speedSummary(rows:SpeedResult[],level?:SpeedResult['level']):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.result==='win').length,losses=matches.filter(r=>r.result==='loss').length
  return {played,wins,losses,draws:played-wins-losses,rate:wins+losses?wins/(wins+losses):null}
}
