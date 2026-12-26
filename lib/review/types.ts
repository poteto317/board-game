import type {Topic} from '../training/topics.ts'
import type {Action,Side} from '../game.ts'

// A grade is a teaching priority, never a probability. Show a concrete
// alternative for every flagged move and, when available, a legal reply
// to the move that was played. These are independent branches.
export type Insight={
  grade:'blunder'|'mistake'|'normal'|'good'
  topic?:Topic
  title:string
  reason:string
  tip:string
  better?:Action
  reply?:Action
}
export type Entry=Insight&{index:number;ply:number;side:Side;move:Action}
export const flagged=(e:Insight)=>e.grade==='blunder'||e.grade==='mistake'
export const gradeNames={blunder:'悪手',mistake:'疑問手',normal:'参考',good:'好手'}
export function same(a:Action,b:Action){
  return a.to===b.to&&a.from===b.from&&a.promotion===b.promotion&&a.drop===b.drop&&a.control===b.control
}
