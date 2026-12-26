import {Chess} from 'chess.js'
import {chessMoves,chessWorth,mate,shogiMoves,shogiWorth} from './royal.ts'
import {square,stone,type Action,type Position} from '../game.ts'
import {pieceNames} from '../notation.ts'
import {shogiLegal,shogiNames,shogiSquare} from '../shogi.ts'

export type Node=ReturnType<typeof chessMoves>[number]
export const list=(p:Position)=>p.shogi?shogiMoves(p):chessMoves(p.fen!,p.repeats)
export const names=(p:Position)=>p.shogi?shogiNames:pieceNames
export const where=(p:Position,to:number)=>p.shogi?shogiSquare(to):square(to)
export const kind=(p:Position,a:Action)=>a.drop??p.cells[a.from!]?.[1]
export const landed=(p:Position,a:Action)=>a.promotion?(p.shogi?kind(p,a).toUpperCase():a.promotion):kind(p,a)
export function taken(p:Position,a:Action){
  if(a.control)return
  if(p.cells[a.to])return p.cells[a.to][1]
  // A diagonal pawn move onto an empty square is en passant.
  if(p.fen&&kind(p,a)==='p'&&a.to%8!==a.from!%8)return 'p'
}
function cost(p:Position,piece?:string){
  if(!piece)return 0
  // Captured shogi pieces become unpromoted material in the other hand.
  return p.shogi?shogiWorth[piece]+shogiWorth[piece.toLowerCase()]:chessWorth[piece]
}
export function gain(p:Position,a:Action){
  if(a.control)return 0
  const values=p.shogi?shogiWorth:chessWorth
  const promotion=a.promotion?values[landed(p,a)]-values[kind(p,a)]:0
  return cost(p,taken(p,a))+promotion
}

// Check legal recaptures rather than counting geometric attacks from
// pinned pieces. An equal trade should not look like a free capture.
function defended(m:Node){
  const {to}=m.action
  if(m.shogi){
    const pos=m.shogi,team=stone(pos.turn)
    return pos.cells.some((c,i)=>c[0]===team&&shogiLegal(pos,i).includes(to))
  }
  const chess=new Chess(m.fen!,{skipValidation:true}),target=square(to)
  return chess.attackers(target,chess.turn()).some(from=>
    chess.moves({square:from,verbose:true}).some(r=>r.to===target))
}
export type Risk={amount:number;reply?:Action}
export function risk(pos:Position,moves:Node[]):Risk{
  let amount=0,reply:Action|undefined
  for(const m of moves){
    if(m.final===mate)return {amount:mate,reply:m.action}
    if(m.final!==undefined||!m.tactical)continue
    let value=gain(pos,m.action)
    if(value<=amount)continue
    if(defended(m))value-=cost(pos,landed(pos,m.action))
    if(value>amount){amount=value;reply=m.action}
  }
  return {amount,reply}
}
