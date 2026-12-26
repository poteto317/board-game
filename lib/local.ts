import {Illegal,initial,other,play,type Action,type Kind,type Position} from './game.ts'
import type {GoSize} from './go.ts'
import type {Opponent} from './cpu/level.ts'
import {newResultId} from './results.ts'

export type Local={id?:string;pos:Position;history:Position[];cpu?:Opponent;updated?:number}
export const start=(kind:Kind,n?:GoSize,cpu?:Opponent):Local=>({id:newResultId(),pos:initial(kind,n),history:[],cpu})

export function cpuTurn(local:Local|null){
  return !!local?.cpu&&!local.pos.outcome&&!local.pos.go?.review&&local.pos.turn!==local.cpu.human
}

// A solo undo returns to the last human decision, including when an
// automatic pass allowed the opponent to make several moves in a row.
export function localTurn(table:Local,a:Action,byCpu=false):Local{
  if(byCpu!==cpuTurn(table))throw new Illegal()
  const {pos,cpu,history}=table
  const actor=cpu?(byCpu?other(cpu.human):cpu.human):pos.turn
  let next=play(pos,a,actor)
  if(cpu&&pos.go?.review&&a.control==='accept')next=play(next,a,other(actor))
  const limit=pos.shogi?39:99
  return {...table,pos:next,history:byCpu?history:[...history.slice(-limit),pos]}
}
export function takeBack(t:Local):Local{
  return t.history.length?{...t,pos:t.history[t.history.length-1],history:t.history.slice(0,-1)}:t
}
export function surrender(t:Local):Local{
  return {...t,pos:{...t.pos,outcome:{winner:other(t.cpu?.human??t.pos.turn),reason:'投了'}}}
}
