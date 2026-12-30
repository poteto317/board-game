import {other,type Side} from '../common.ts'
import {resultBook} from '../resultBook.ts'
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

const scores=resultBook<MemoryResult>(memoryPrefix,isMemoryResult,parseMemory)
export const memorySaveStatus=scores.status
export const saveMemory=scores.save

export function readMemory(mode?:Mode){
  return scores.read().filter(r=>!mode||mode===(r.level==='online'?'online':'cpu')).sort((a,b)=>b.at-a.at)
}

export function memorySummary(rows:MemoryResult[],level?:MemoryResult['level']):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.result==='win').length,losses=matches.filter(r=>r.result==='loss').length
  return {played,wins,losses,draws:played-wins-losses,rate:wins+losses?wins/(wins+losses):null}
}
