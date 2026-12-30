import { Chess, type Square, type PieceSymbol } from 'chess.js'
import { Illegal,other,stone,validIndex,type Side } from './common.ts'
import { goAction,goStart,goLegal,type GoState,type GoSize } from './go.ts'
import { shogiAction,shogiStart,shogiLegal,type ShogiState } from './shogi.ts'
export { Illegal,other,stone,type Side } from './common.ts'

const classicTitles = { reversi: 'リバーシ', chess: 'チェス', gomoku: '五目並べ', go:'囲碁', shogi:'将棋' } as const
export type Kind = keyof typeof classicTitles
export const games = Object.keys(classicTitles) as Kind[]
export const titles = {...classicTitles,mahjong:'麻雀',daifugo:'大富豪',poker:'ポーカー'} as const
export type GameKind = keyof typeof titles
export const allGames = Object.keys(titles) as GameKind[]
export type Cell = string
export type Action = {
  to: number
  from?: number
  promotion?: string
  drop?:string
  control?:'pass'|'mark'|'resume'|'accept'|'declare'
}
export type Position = {
  kind: Kind
  turn: Side
  cells: Cell[]
  ply: number
  last?: Action
  flips?: number[]
  passed?: Side
  line?: number[]
  fen?: string
  go?: GoState
  shogi?: ShogiState
  repeats?: Record<string,number>
  check?: number
  outcome?: { winner: Side | null; reason: string }
}
export const size = (kind:Kind) => kind === 'gomoku' ? 15 : kind==='go'||kind==='shogi'?9:8
export const sideName = (kind:Kind, side:Side) => kind==='shogi'?(side===0?'先手':'後手'):(kind==='chess') === (side===0) ? '白' : '黒'
export const square = (i:number) => ('abcdefgh'[i%8] + (8 - Math.floor(i/8))) as Square
const index = (sq:string) => 'abcdefgh'.indexOf(sq[0]) + (8-Number(sq[1]))*8
export const chessCells = (game:Chess) => game.board().flat().map(piece => piece ? piece.color+piece.type : '')
const key = (game:Chess) => game.fen().split(' ').slice(0,4).join(' ')
const axes = [[1,0],[0,1],[1,1],[1,-1]]

export function initial(kind:Kind,n?:GoSize):Position {
  if(kind==='go')return goStart(n)
  if(kind==='shogi')return shogiStart()
  if(!games.includes(kind))throw new Illegal()
  const cells:string[] = Array(size(kind)**2).fill('')
  if(kind==='chess') {
    const board=new Chess()
    return {kind,turn:0,cells:chessCells(board),fen:board.fen(),ply:0,repeats:{[key(board)]:1}}
  }
  if(kind==='reversi') {
    cells[27]=cells[36]='w'
    cells[28]=cells[35]='b'
  }
  return {kind,turn:0,cells,ply:0}
}
function ray(cells:Cell[],n:number,start:number,dx:number,dy:number,value:string) {
  const line:number[]=[]
  let x=start%n+dx, y=Math.floor(start/n)+dy
  while(x>=0&&y>=0&&x<n&&y<n&&cells[y*n+x]===value) {
    line.push(y*n+x)
    x+=dx;y+=dy
  }
  return {line,next:x>=0&&x<n&&y>=0&&y<n?cells[y*n+x]:undefined}
}
export function captures(cells:Cell[],i:number,who:Side){
  if(cells[i]!=='')return []
  const ids:number[]=[]
  for(const [x,y] of axes)for(const direction of [-1,1]){
    const {line,next}=ray(cells,8,i,x*direction,y*direction,stone(other(who)))
    if(next===stone(who))ids.push(...line)
  }
  return ids
}
export function legal(pos:Position,from?:number):number[] {
  if(pos.outcome)return []
  if(pos.kind==='shogi')return shogiLegal(pos,from)
  if(pos.kind==='go')return goLegal(pos)
  if(pos.kind==='chess'){
    if(from===undefined||from<0||from>=64)return []
    return [...new Set(new Chess(pos.fen).moves({square:square(from),verbose:true}).map(m=>index(m.to)))]
  }
  const result:number[]=[]
  pos.cells.forEach((v,i)=>{
    if(!v&&(pos.kind==='gomoku'||captures(pos.cells,i,pos.turn).length))result.push(i)
  })
  return result
}
export function score(pos:Position) {
  return [pos.cells.filter(v=>v==='b').length,pos.cells.filter(v=>v==='w').length]
}
export function promotionNeeded(pos:Position,from:number,to:number){
  return pos.kind==='chess' && pos.cells[from]?.[1]==='p' && (to<8||to>=56)
}
function chessMove(pos:Position,action:Action):Position{
  const {from,to,promotion}=action
  if(!validIndex(from,64)||promotion!==undefined&&!['q','r','b','n'].includes(promotion))throw new Illegal()
  const game=new Chess(pos.fen)
  let move
  try {
    move=game.move({from:square(from),to:square(to),promotion:(promotion||'q') as PieceSymbol})
  } catch {throw new Illegal()}
  const last:Action={from,to}
  if(move.promotion)last.promotion=move.promotion
  const next:Position={kind:'chess',cells:chessCells(game),turn:other(pos.turn),ply:pos.ply+1,last,fen:game.fen()}
  const repetitions=move.piece==='p'||move.captured?{}:{...pos.repeats}
  const k=key(game)
  repetitions[k]=(repetitions[k]||0)+1
  next.repeats=repetitions
  if(game.inCheck())next.check=next.cells.indexOf(game.turn()+'k')
  if(game.isCheckmate())next.outcome={winner:pos.turn,reason:'チェックメイト'}
  else if(game.isStalemate())next.outcome={winner:null,reason:'ステイルメイト'}
  else if(game.isInsufficientMaterial())next.outcome={winner:null,reason:'戦力不足'}
  else if(repetitions[k]>=3)next.outcome={winner:null,reason:'同一局面が3回出現'}
  else if(game.isDrawByFiftyMoves())next.outcome={winner:null,reason:'50手ルール'}
  return next
}
export function play(pos:Position, action:Action,actor:Side=pos.turn):Position {
  if(pos.outcome||!action||typeof action!=='object')throw new Illegal()
  if(pos.kind==='go')return goAction(pos,action,actor)
  if(actor!==pos.turn)throw new Illegal()
  if(pos.kind==='shogi')return shogiAction(pos,action)
  if(!validIndex(action.to,pos.cells.length)||action.control!==undefined||action.drop!==undefined)throw new Illegal()
  if(pos.kind==='chess')return chessMove(pos,action)
  const {to}=action
  if(pos.cells[to]!=='')throw new Illegal()
  const cells=[...pos.cells], value=stone(pos.turn)
  const next:Position={kind:pos.kind,cells,turn:other(pos.turn),last:{to},ply:pos.ply+1}
  if(pos.kind==='reversi'){
    const flipped=captures(cells,to,pos.turn)
    if(!flipped.length)throw new Illegal()
    next.flips=flipped
    cells[to]=value
    for(const id of flipped)cells[id]=value
    if(!legal(next).length) {
      next.turn=pos.turn
      if(legal(next).length)next.passed=other(pos.turn)
      else{
        const [black,white]=score(next)
        next.outcome={winner:black===white?null:black>white?0:1,reason:'黒 '+black+' 対 白 '+white}
      }
    }
  } else {
    cells[to]=value
    for(const [x,y] of axes){
      const line=[...ray(cells,15,to,-x,-y,value).line.reverse(),to,...ray(cells,15,to,x,y,value).line]
      if(line.length>=5){next.line=line;next.outcome={winner:pos.turn,reason:'五目達成'};break}
    }
    if(!next.outcome&&!cells.includes(''))next.outcome={winner:null,reason:'盤が埋まりました'}
  }
  return next
}
