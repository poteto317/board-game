import {other,type Side} from '../common.ts'
import {resultBook} from '../resultBook.ts'
import type {Finish,Mode,Summary} from '../results.ts'
import {ownPotted,type Game} from './game.ts'
import {billiardsPrefix,isBilliardsResult,parseBilliards,type BilliardsResult} from './result.ts'
export type {BilliardsResult} from './result.ts'

export function resultFor(board:Game,seat:Side,level:BilliardsResult['level'],finish:Finish,outcome:{winner:Side|null}):BilliardsResult{
  return {id:finish.id,at:finish.at,level,potted:ownPotted(board,seat),rival:ownPotted(board,other(seat)),
    result:outcome.winner===seat?'win':'loss'}
}

const scores=resultBook<BilliardsResult>(billiardsPrefix,isBilliardsResult,parseBilliards)
export const billiardsSaveStatus=scores.status
export const saveBilliards=scores.save

export function readBilliards(mode?:Mode){
  return scores.read().filter(r=>!mode||mode===(r.level==='online'?'online':'cpu')).sort((a,b)=>b.at-a.at)
}

export function billiardsSummary(rows:BilliardsResult[],level?:BilliardsResult['level']):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.result==='win').length,losses=played-wins
  return {played,wins,losses,draws:0,rate:played?wins/played:null}
}
