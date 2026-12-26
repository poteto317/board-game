import type {Action,Kind} from '../game.ts'

// Only compact identifiers travel with a move. A paused turn should never
// borrow a different game's explanation when restored from storage.
const royal=['only','random','shortlist','win','quick','search'] as const
const methods={
  chess:royal,shogi:royal,
  reversi:['only','random','flips','quick','onePly','search','endgame'],
  gomoku:['only','shortlist','opening','center','win','block','fork','ranked','top','nearby','quick','search'],
  go:['goPool','goShortlist','goTop','goReply','answerPass','noGain','longGame']
} as const
export type Method=typeof methods[Kind][number]
// A reply belongs to the chosen move of a completed search iteration.
// Partial searches, forced moves and random picks never invent a reply.
export type Variation={reply?:Action}
export type Decision=Variation&{move:Action;method:Method}
export function isMethod(kind:Kind,value:unknown):value is Method{
  return methods[kind].some(m=>m===value)
}

export const firstFive=[112,111,113,97,127]
export function matchesDecision(kind:Kind,move:Action,method:unknown,ply:number,afterPass:boolean){
  if(!move||!isMethod(kind,method))return false
  if(method==='center')return ply===0&&move.to===firstFive[0]
  if(method==='opening')return ply===0&&firstFive.includes(move.to)
  if(kind!=='go')return true
  const pass=move.control==='pass'&&move.to===-1
  if(afterPass)return pass&&method==='answerPass'
  if(method==='answerPass')return false
  if(method==='longGame'||method==='noGain')return pass
  return move.control===undefined&&Number.isInteger(move.to)&&move.to>=0
}
