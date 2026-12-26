import {initial,play,type Action,type Kind} from '../game.ts'
import {inspectMove} from '../review/analyze.ts'
import {flagged} from '../review/types.ts'
import type {Question} from './questions.ts'

// Opt-in examples for a new device. No Result, identity or progress key
// is created. The final move in each short line is the move to improve.
export type LessonMove=number|[number,number,string?]|[string,number]
const samples:Record<Kind,LessonMove[]>={
  reversi:[19,18,17],
  chess:[[53,45],[12,28],[54,38],[1,18]],
  gomoku:[0,30,1,45,2,60,3,16],
  go:[1,0,33,30],
  shogi:[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],[5,6]]
}

export function example(kind:Kind):Question{
  return fromLine(kind,samples[kind])
}

export function fromLine(kind:Kind,moves:LessonMove[]):Question{
  const line=moves.map<Action>(a=>typeof a==='number'?{to:a}:typeof a[0]==='string'?
    {drop:a[0],to:a[1]}:{from:a[0],to:a[1],promotion:a[2]})
  const original=line.pop()!
  const sample=line.reduce((p,a)=>play(p,a),initial(kind))
  const after=play(sample,original),entry=inspectMove(sample,after)
  if(!entry.better||!flagged(entry))throw Error('Invalid example')
  return {sample,item:{...entry,better:entry.better,index:after.ply,ply:after.ply,side:sample.turn,move:after.last!}}
}
