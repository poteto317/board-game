import {other,type Side} from '../common.ts'
import {activeBook} from '../player/book.ts'
import type {Finish,Mode,Summary} from '../results.ts'
import type {Board} from './game.ts'
import {isMemoryResult,parseMemory,memoryPrefix,type MemoryResult} from './result.ts'
export type {MemoryResult} from './result.ts'

export function resultFor(board:Board,seat:Side,level:MemoryResult['level'],finish:Finish,outcome?:{winner:Side|null}):MemoryResult{
  const pairs=board.scores[seat],rival=board.scores[other(seat)]
  const winner=outcome?outcome.winner:pairs===rival?null:pairs>rival?seat:other(seat)
  return {id:finish.id,at:finish.at,level,size:board.cards.length,pairs,rival,
    result:winner===null?'draw':winner===seat?'win':'loss'}
}

export function memorySaveStatus(row:MemoryResult){
  const book=activeBook(),key=memoryPrefix+row.id
  if(!book||!isMemoryResult(row)||book.hasConflict(key))return 'conflict'
  const raw=book.read(key)
  if(raw===null)return 'missing'
  const current=parseMemory(raw)
  if(!current||Object.entries(row).some(([k,v])=>current[k as keyof MemoryResult]!==v))return 'conflict'
  if(!book.changed(key))return 'saved'
  return book.state.sync==='retry'?'retry':'saving'
}

export function saveMemory(row:MemoryResult){
  const status=memorySaveStatus(row)
  if(status==='missing')return !!activeBook()?.write(memoryPrefix+row.id,JSON.stringify(row))
  return status!=='conflict'
}

export function readMemory(mode?:Mode){
  const book=activeBook()
  if(!book)return []
  const rows=new Map<string,MemoryResult>()
  for(const raw of book.values(memoryPrefix)){
    const r=parseMemory(raw)
    if(r&&(!mode||mode===(r.level==='online'?'online':'cpu'))&&book.read(memoryPrefix+r.id)===raw)rows.set(r.id,r)
  }
  return [...rows.values()].sort((a,b)=>b.at-a.at)
}

export function memorySummary(rows:MemoryResult[],level?:MemoryResult['level']):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.result==='win').length,losses=matches.filter(r=>r.result==='loss').length
  return {played,wins,losses,draws:played-wins-losses,rate:wins+losses?wins/(wins+losses):null}
}
