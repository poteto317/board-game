import {Illegal,initial,other,play,type Action,type Kind,type Position} from './game.ts'
import type {GoSize} from './go.ts'
import type {Opponent} from './cpu/level.ts'
import type {Method} from './cpu/decision.ts'
import {afterMove,type Coach} from './coach/session.ts'
import {newResultId} from './results.ts'
import {appendStep,beginLine,canPractice,type Line} from './replay.ts'

export type Local={
  id?:string;pos:Position;history:Position[];cpu?:Opponent;updated?:number
  line?:Line;offsets?:number[];practice?:boolean;coach?:Coach
}
export const start=(kind:Kind,n?:GoSize,cpu?:Opponent):Local=>({
  id:newResultId(),pos:initial(kind,n),history:[],offsets:[],cpu,line:beginLine()
})
export function practice(pos:Position,cpu:Opponent):Local{
  if(!canPractice(pos))throw new Illegal()
  return {id:newResultId(),pos,history:[],offsets:[],cpu,line:beginLine(pos),practice:true}
}
export function startCoach(kind:Kind,n:GoSize|undefined,cpu:Opponent):Local{
  return {...start(kind,n,cpu),practice:true,coach:{}}
}
export function continueCoach(t:Local):Local{
  return t.coach?.note&&!t.pos.outcome?{...t,coach:{}}:t
}

export function restart(t:Local):Local{
  if(t.coach&&t.cpu)return startCoach(t.pos.kind,t.pos.go?.n,t.cpu)
  return t.practice&&t.line?.start&&t.cpu?practice(t.line.start,t.cpu):start(t.pos.kind,t.pos.go?.n,t.cpu)
}

export function cpuTurn(local:Local|null){
  return !!local?.cpu&&!local.coach?.note&&!local.pos.outcome&&!local.pos.go?.review&&local.pos.turn!==local.cpu.human
}

// Keep one line of moves, with a cursor for each undo snapshot. The line
// remains complete even after older snapshots fall out of the undo window.
export function localTurn(table:Local,a:Action,byCpu=false,method?:Method,reply?:Action):Local{
  if(table.coach?.note||byCpu!==cpuTurn(table))throw new Illegal()
  const {pos,cpu,history,offsets=[]}=table
  const actor=cpu?(byCpu?other(cpu.human):cpu.human):pos.turn
  const old=table.line??beginLine(pos)
  let next=play(pos,a,actor)
  let line=appendStep(old,pos,a,actor,next)
  if(cpu&&pos.go?.review&&a.control==='accept'){
    const final=play(next,a,other(actor))
    line=appendStep(line,next,a,other(actor),final)
    next=final
  }
  const limit=pos.shogi?39:99
  const coaching=table.coach&&cpu?{coach:afterMove(pos,next,a,actor,cpu.human,method,reply)}:{}
  return {...table,...coaching,pos:next,line,history:byCpu?history:[...history.slice(-limit),pos],
    offsets:byCpu?offsets:[...offsets.slice(-limit),old.steps.length]}
}
export function takeBack(t:Local):Local{
  if(!t.history.length)return t
  const pos=t.history[t.history.length-1],offsets=t.offsets??[]
  const end=offsets[offsets.length-1]
  const line=t.line&&end!==undefined?{...t.line,steps:t.line.steps.slice(0,end)}:beginLine(pos)
  return {...t,...(t.coach?{coach:{}}:{}),pos,history:t.history.slice(0,-1),line,offsets:offsets.slice(0,-1)}
}
export function surrender(t:Local):Local{
  return {...t,...(t.coach?{coach:{}}:{}),line:t.line??beginLine(t.pos),pos:{...t.pos,outcome:{winner:other(t.cpu?.human??t.pos.turn),reason:'投了'}}}
}
