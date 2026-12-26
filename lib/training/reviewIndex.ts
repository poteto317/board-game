import type {Side} from '../game.ts'
import type {Result} from '../results.ts'
import {collect} from '../drill/questions.ts'
import {flagged,type Entry} from '../review/types.ts'

// Do not retain an entire game analysis just for the graph. Count the
// actual player on each turn, including passes and non-alternating turns.
export function reviewIndex(entries:Entry[]){
  const turns:[number,number]=[0,0]
  for(const entry of entries)turns[entry.side]++
  return {turns,issues:entries.filter(flagged)}
}
export type Index=ReturnType<typeof reviewIndex>
export type MatchCount={id:string;at:number;turns:number}

export function personalReview(record:Result,index:Index,chosen?:Side){
  const side=record.mode==='shared'?chosen:record.side
  const turns=side===undefined?0:index.turns[side]
  return {
    questions:collect(record,index.issues,chosen),
    // A clean record counts as 0%, but a spectator has no rate.
    match:turns?{id:record.id,at:record.at,turns}:undefined
  }
}
