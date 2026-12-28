import type {Attempt} from '../training/track.ts'
import type {Move} from './model.ts'
import type {Replay} from './replay.ts'
import type {PokerResult} from './result.ts'
import {review,sameMove,type Advice,type Finding} from './review.ts'
import type {View} from './view.ts'

export type Exercise={record:PokerResult;seat:number;finding:Finding}
export type Problem={v:View;initial:number[];finding:Finding}
export type Grade={advice:Advice;verdict:'best'|'also'|'repeat'|'retry'}

export const correct=(grade?:Grade)=>grade?.verdict==='best'||grade?.verdict==='also'

export function attempt(grade:Grade|undefined,hint:boolean):Attempt{
  if(!grade)return 'reveal'
  if(!correct(grade))return 'miss'
  return hint?'hint':'solo'
}

// Keep the library small. Read the validated replay again when the user
// opens a question, retaining only information available before that turn.
export function restore({record,seat,finding}:Exercise,game:Replay|null):Problem|null{
  const i=finding.step-1
  const v=game?.frames[i],move=game?.moves[i]
  if(!game||!v||!move||!finding.mistake||v.result||v.turn!==seat||v.seat!==seat||
    v.count!==record.count||v.variant!==record.variant||!sameMove(move,finding.actual.move))return null
  return {v,initial:game.frames[0].hand,finding}
}

export function exercises(record:PokerResult,game:Replay,findings:Finding[]):Exercise[]{
  const seat=game.frames[0].seat
  return findings.map(finding=>({record,seat,finding})).filter(item=>restore(item,game))
}

export function* grade({v,initial,finding}:Problem,answer:Move):Generator<void,Grade>{
  // A custom size may beat the default bet. Both the best alternative
  // and the paired sampling error must come from the answer's own trial.
  const advice=yield* review(v,answer,initial)
  if(sameMove(answer,finding.actual.move))return {advice,verdict:'repeat'}
  if(!advice.gap)return {advice,verdict:'best'}
  const better=advice.actual.net>finding.actual.net
  return {advice,verdict:better&&!advice.mistake?'also':'retry'}
}
