import assert from 'node:assert/strict'
import test from 'node:test'
import {Chess} from 'chess.js'
import {initial,play} from '../lib/game.ts'
import {ChessBoard,actionOf} from '../lib/cpu/chessBoard.ts'

const seeded=(value=43)=>()=>(value=value*48271%2147483647)/2147483647
const name=i=>'abcdefgh'[i%8]+(8-(i>>3))
const uci=a=>name(a.from)+name(a.to)+(a.promotion??'')
const key=fen=>fen.split(' ').slice(0,4).join(' ')
const hash=b=>b.lo+'/'+b.hi

function legalMoves(board){
  const list=new Int32Array(256),n=board.moves(list)
  return [...list.slice(0,n)].filter(m=>{
    if(!board.make(m))return false
    board.unmake()
    return true
  })
}
function perft(board,depth){
  const list=new Int32Array(256),n=board.moves(list)
  let total=0
  for(let i=0;i<n;i++)if(board.make(list[i])){
    total+=depth>1?perft(board,depth-1):1
    board.unmake()
  }
  return total
}

test('legal move counts match the published perft values, including every special move',()=>{
  for(const [fen,...counts] of [
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',20,400,8902,197281],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',48,2039,97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',14,191,2812,43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',6,264,9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',44,1486,62379]
  ]){
    const board=new ChessBoard().load(fen)
    const before=[...board.cells],first=hash(board)
    counts.forEach((n,i)=>assert.equal(perft(board,i+1),n,fen+' depth '+(i+1)))
    assert.deepEqual([...board.cells],before)
    assert.equal(hash(board),first)
  }
})

test('random games agree with the rules on moves, checks, material and repeated positions',()=>{
  const random=seeded(),seen=new Map()
  let repeats=0,insufficient=0
  for(let g=0;g<24;g++){
    let pos=initial('chess')
    const board=new ChessBoard().load(pos.fen)
    while(!pos.outcome){
      const rules=new Chess(pos.fen)
      const moves=legalMoves(board)
      assert.deepEqual(moves.map(m=>uci(actionOf(m))).sort(),
        rules.moves({verbose:true}).map(m=>m.lan).sort(),pos.fen)
      assert.equal(board.inCheck(),rules.inCheck())
      // The incremental key identifies exactly the positions that the game
      // counts as repeated, with their castling and en passant rights.
      assert.equal(hash(board),hash(new ChessBoard().load(pos.fen)),pos.fen)
      const k=key(pos.fen)
      if(seen.has(hash(board)))assert.equal(seen.get(hash(board)),k)
      seen.set(hash(board),k)
      const move=moves[Math.floor(random()*moves.length)]
      pos=play(pos,actionOf(move))
      assert.ok(board.make(move))
      assert.equal(board.half,Number(pos.fen.split(' ')[4]))
      assert.equal(board.insufficient(),new Chess(pos.fen).isInsufficientMaterial())
    }
    if(pos.outcome.reason==='同一局面が3回出現')repeats++
    if(pos.outcome.reason==='戦力不足')insufficient++
  }
  assert.equal(new Set(seen.values()).size,seen.size,'one key per position')
  assert.ok(repeats+insufficient>0)
})

test('rights that differ only in castling or a legal en passant capture get different keys',()=>{
  const at=fen=>hash(new ChessBoard().load(fen))
  const castle='r3k2r/8/8/8/8/8/8/R3K2R w '
  assert.equal(new Set(['KQkq','KQk','Kkq','-'].map(r=>at(castle+r+' - 0 1'))).size,4)
  const passant='4k3/8/8/3pP3/8/8/8/4K3 w - '
  assert.notEqual(at(passant+'d6 0 1'),at(passant+'- 0 1'))
  // The capturing pawn is pinned, or no pawn can capture at all.
  for(const fen of ['4r1k1/8/8/3pP3/8/8/8/4K3 w - ','4k3/8/8/3p4/8/8/8/4K3 w - '])
    assert.equal(at(fen+'d6 0 1'),at(fen+'- 0 1'))
})
