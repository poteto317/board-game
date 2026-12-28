import {legal} from './bet.ts'
import {exercises,type Exercise} from './drill.ts'
import {total} from './model.ts'
import type {Replay} from './replay.ts'
import type {PokerResult} from './result.ts'
import type {Finding} from './review.ts'
import type {View} from './view.ts'

export const topics=['exchange','pressure','opening','response','closing','middle'] as const
export type Topic=typeof topics[number]
export type HandTopics={
  record:PokerResult
  counts:Record<Topic,number>
  spots:{topic:Topic;item:Exercise}[]
}

// Classify the opportunity, not the action the player or the coach chose.
export function classify(v:View):Topic{
  if(v.stage==='draw')return 'exchange'
  const {call}=legal(v)
  if(call>0&&(call===v.stack[v.seat]||2*call>=total(v.paid)))return 'pressure'
  if(v.stage==='preflop')return 'opening'
  if(call)return 'response'
  return v.stage==='final'||v.stage==='river'?'closing':'middle'
}

export function handTopics(record:PokerResult,game:Replay,findings:Finding[]):HandTopics{
  const counts={exchange:0,pressure:0,opening:0,response:0,closing:0,middle:0}
  // The replay contains a move only on the player's own voluntary turns.
  // Findings may be sorted by gap, so always use the original step.
  for(const [i,move] of game.moves.entries()){
    if(move)counts[classify(game.frames[i])]++
  }
  const spots=exercises(record,game,findings).map(item=>({
    topic:classify(game.frames[item.finding.step-1]),item
  }))
  return {record,counts,spots}
}
