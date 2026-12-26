import {play,square,type Action,type Position} from '../game.ts'
import {moveText} from '../notation.ts'
import {shogiPromotion} from '../shogi.ts'

export type Hint={
  move:Action
  goal:string
  reason:string
  reply?:Action
  follow?:Action
}

export function hintName(pos:Position,a:Action){
  if(pos.fen&&a.from!==undefined&&pos.cells[a.from][1]==='k'&&Math.abs(a.from-a.to)===2){
    return 'キング '+square(a.from)+' → '+square(a.to)+'（キャスリング）'
  }
  const label=moveText(pos,a)
  if(pos.shogi&&a.from!==undefined&&!a.promotion&&shogiPromotion(pos,a.from,a.to)==='choice'){
    return label.replace('（','不成（')
  }
  return label
}

// Generate the preview independently of the live table. No moves, undo
// snapshots, clocks or results are committed when requesting a hint.
export function hintLine(pos:Position,hint:Hint){
  const moves=[hint.move]
  if(hint.reply)moves.push(hint.reply)
  if(hint.follow&&hint.reply)moves.push(hint.follow)
  const frames=[pos]
  for(const move of moves)frames.push(play(frames[frames.length-1],move))
  return {moves,frames}
}
