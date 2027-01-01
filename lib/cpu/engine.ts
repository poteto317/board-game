import type {Position,Action} from '../game.ts'
import type {Decision} from './decision.ts'
import {tuning} from './reversiLevels.ts'
import {masterMove} from './reversiExpert.ts'
import {policyMove} from './reversiPolicy.ts'
import {chessPolicy} from './chessLevels.ts'
import {profileMove} from './chessSearch.ts'
import {gomokuPolicy} from './gomokuLevels.ts'
import {gomokuMove} from './gomokuSearch.ts'
import {goPolicy} from './goLevels.ts'
import {goMove} from './goSearch.ts'
import type {Level,Strength} from './level.ts'
import {budget,type Options} from './search.ts'
import {reversi} from './reversi.ts'
import {gomoku} from './gomoku.ts'
import {go} from './go.ts'
import {royal} from './royal.ts'

type EngineOptions=Options&Omit<Strength,'level'>

export function choose(pos:Position,level:Level,options:EngineOptions={}):Action{
  return decide(pos,level,options).move
}

export function decide(pos:Position,level:Level,options:EngineOptions={}):Decision{
  if(pos.outcome||pos.go?.review)throw Error('The game is not waiting for a move')
  if(options.reversiId!==undefined){
    if(pos.kind!=='reversi')throw Error('Reversi strategy used in another game')
    const profile=tuning(options.reversiId,level)
    const random=options.random??Math.random
    return profile.master===undefined?policyMove(pos,profile.rate,random):masterMove(pos,profile.master,random)
  }
  if(options.chessId!==undefined){
    if(pos.kind!=='chess')throw Error('Chess strategy used in another game')
    const {time,random=Math.random}=options
    const {move,method,reply}=profileMove(pos,chessPolicy(options.chessId,level),{random,time})
    return {move,method,...(reply?{reply}:{})}
  }
  if(options.gomokuId!==undefined){
    if(pos.kind!=='gomoku')throw Error('Gomoku strategy used in another game')
    const {time,random=Math.random}=options
    const {move,method,reply}=gomokuMove(pos,gomokuPolicy(options.gomokuId,level),{random,time})
    return {move,method,...(reply?{reply}:{})}
  }
  if(options.goId!==undefined){
    if(pos.kind!=='go')throw Error('Go strategy used in another game')
    const {time,random=Math.random}=options
    const {move,method,reply}=goMove(pos,goPolicy(options.goId,level),{random,time})
    return {move,method,...(reply?{reply}:{})}
  }
  const search=budget(level,options)
  switch(pos.kind){
    case 'reversi':return reversi(pos,search)
    case 'gomoku':return gomoku(pos,search)
    case 'go':return go(pos,search)
    case 'chess':
    case 'shogi':return royal(pos,search)
  }
}
