import {Illegal,play,type Action,type Position} from '../game.ts'
import {list} from '../cpu/tactics.ts'
import {goGrid} from '../cpu/go.ts'
import {mate} from '../cpu/royal.ts'
import {inspectMove} from '../review/analyze.ts'
import {flagged,same} from '../review/types.ts'
import type {Focus} from './questions.ts'

export type Verdict='correct'|'alternative'|'repeat'|'retry'|'other'
export type Answer={move:Action;verdict:Verdict;reason:string}
export const solved=(v:Verdict)=>v==='correct'||v==='alternative'

// A recommended move is one verified improvement, not necessarily unique.
// Only label an alternative a solution when there is evidence for it.
export function judge(pos:Position,item:Focus,input:Action):Answer{
  if(pos.turn!==item.side||pos.ply+1!==item.ply||pos.go?.review)throw new Illegal()
  const after=play(pos,input)
  // Forced shogi promotions and chess promotions are normalized by play.
  // An entering-king declaration leaves the previous move on the board.
  const move=input.control==='declare'?input:after.last!
  if(same(move,item.better))return {move,verdict:'correct',reason:item.tip}
  if(same(move,item.move))return {move,verdict:'repeat',reason:item.reason}
  if(after.outcome?.winner===pos.turn)return {move,verdict:'alternative',reason:after.outcome.reason+'。この手でも勝てます。'}
  if(after.outcome)return {move,verdict:'other',reason:'この手で'+after.outcome.reason+'になります。'}
  const check=inspectMove(pos,after)
  if(flagged(check))return {move,verdict:'retry',reason:check.reason}
  if(check.grade==='good')return {move,verdict:'alternative',reason:check.reason}
  // The review enumerates the four open star points in index order.
  // Do not require its first choice when the same shape is available.
  if(pos.go&&!item.reply&&pos.ply<Math.min(16,pos.go.n+2)){
    const grid=goGrid(pos.go.n)
    const open=(to:number)=>grid[to]?.star===24&&grid[to].near.every(i=>!pos.cells[i])
    if(grid[item.move.to]?.edge===0&&open(item.better.to)&&open(move.to)){
      return {move,verdict:'alternative',reason:'この星も上下左右が空いていて、隅から両側に広げられます。'}
    }
  }
  // Several defences may prevent mate even when the review names only one.
  if((pos.fen||pos.shogi)&&item.reply){
    const actual=play(pos,item.move)
    if(play(actual,item.reply).outcome?.winner===actual.turn&&
        !list(after).some(m=>m.final===mate)){
      return {move,verdict:'alternative',reason:'この手でも、次の1手での'+(pos.shogi?'詰み':'チェックメイト')+'を防げます。'}
    }
  }
  // Neutral legal moves are not necessarily mistakes, nor are all of
  // them solutions. Show what actually happened and offer comparison.
  return {move,verdict:'other',reason:check.reason}
}
