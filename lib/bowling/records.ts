import {other,type Side} from '../common.ts'
import {resultBook} from '../resultBook.ts'
import type {Finish,Mode,Summary} from '../results.ts'
import {winners,type Game} from './game.ts'
import {total} from './score.ts'
import {bowlingPrefix,isBowlingResult,parseBowling,type BowlingResult} from './result.ts'
export type {BowlingResult} from './result.ts'

export function resultFor(board:Game,seat:Side,level:BowlingResult['level'],finish:Finish,outcome?:{winner:Side|null;reason:string}):BowlingResult{
  const score=total(board.rolls[seat]),rival=total(board.rolls[other(seat)])
  const best=winners(board)
  const winner=outcome?outcome.winner:best.length>1?null:best[0]
  return {id:finish.id,at:finish.at,level,score,rival,
    result:winner===null?'draw':winner===seat?'win':'loss',resigned:outcome?.reason==='投了'}
}

const scores=resultBook<BowlingResult>(bowlingPrefix,isBowlingResult,parseBowling)
export const bowlingSaveStatus=scores.status
export const saveBowling=scores.save

export function readBowling(mode?:Mode){
  return scores.read().filter(r=>!mode||mode===(r.level==='online'?'online':'cpu')).sort((a,b)=>b.at-a.at)
}

export function bowlingSummary(rows:BowlingResult[],level?:BowlingResult['level']):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.result==='win').length,losses=matches.filter(r=>r.result==='loss').length
  return {played,wins,losses,draws:played-wins-losses,rate:wins+losses?wins/(wins+losses):null}
}
