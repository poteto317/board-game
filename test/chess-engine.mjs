import assert from 'node:assert/strict'
import test from 'node:test'
import {Chess} from 'chess.js'
import {initial,play} from '../lib/game.ts'
import {ChessBoard,actionOf} from '../lib/cpu/chessBoard.ts'
import {evaluate} from '../lib/cpu/chessEval.ts'
import {mate,profileMove,searchChess} from '../lib/cpu/chessSearch.ts'
import {stageOf} from '../lib/cpu/chessProfile.ts'
import {chessStages,interval} from '../lib/cpu/chessStages.ts'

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

const at=(fen,repeats={})=>{
  const rules=new Chess(fen)
  return {...initial('chess'),fen,turn:rules.turn()==='w'?0:1,repeats,
    cells:rules.board().flat().map(p=>p?p.color+p.type:'')}
}
const limits=(depth,more={})=>({depth,nodes:Infinity,noise:0,random:0,...more})
const search=(pos,l,options={})=>searchChess(pos,l,{random:()=>.5,...options})
function legalReply(pos,d){
  const next=play(pos,d.move)
  if(d.reply)play(next,d.reply)
  return next
}

test('the evaluation is the same after swapping colours and flipping the board',()=>{
  const random=seeded(7)
  for(let g=0;g<8;g++){
    let pos=initial('chess')
    while(!pos.outcome&&pos.ply<120){
      const [board,castling]=[pos.fen.split(' ')[0],pos.fen.split(' ')[2]]
      const swap=s=>[...s].map(c=>c===c.toLowerCase()?c.toUpperCase():c.toLowerCase()).join('')
      const flipped=swap(board.split('/').reverse().join('/'))+(pos.turn?' w ':' b ')+swap(castling)+' - 0 1'
      assert.equal(evaluate(new ChessBoard().load(pos.fen)),evaluate(new ChessBoard().load(flipped)),pos.fen)
      const moves=new Chess(pos.fen).moves({verbose:true}),m=moves[Math.floor(random()*moves.length)]
      pos=play(pos,actionOf(legalMoves(new ChessBoard().load(pos.fen)).find(x=>uci(actionOf(x))===m.lan)))
    }
  }
})

test('mates, hanging pieces and stalemates are read correctly',()=>{
  const best=(fen,depth=4)=>search(at(fen),limits(depth))
  for(const fen of ['6k1/5ppp/8/8/8/8/8/K2R4 w - - 0 1','k7/8/1K6/8/8/8/8/7R w - - 0 1']){
    const d=best(fen,1)
    assert.equal(d.method,'win')
    assert.equal(d.reply,undefined)
    assert.equal(play(at(fen),d.move).outcome.reason,'チェックメイト')
  }
  // Mate in two: every reply loses to an immediate mate.
  const two=at('kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1')
  const first=search(two,limits(4))
  assert.equal(uci(first.move),'a1a6')
  assert.ok(first.value>mate-10)
  assert.equal(uci(best('4k3/8/8/3q4/4P3/8/8/4K3 w - - 0 1',2).move),'e4d5')
  // Several queen moves leave the bare king without a move, a draw.
  const queen=at('7k/8/8/6Q1/8/8/8/K7 w - - 0 1')
  assert.equal(play(queen,best(queen.fen,3).move).outcome,undefined)
  // Far behind, giving up the queen draws because taking it is stalemate.
  const save=at('k7/8/1Q6/8/8/6q1/5r2/7K w - - 0 1')
  assert.equal(search(save,limits(3)).value,0)
})

test('a third repetition and the fifty-move rule count as draws',()=>{
  // White is far ahead, but one of its moves repeats a position for the
  // third time. Play the game itself so the counts come from the rules.
  let pos=at('6k1/5ppp/8/8/8/8/5PPP/Q5K1 w - - 0 1')
  pos.repeats={[key(pos.fen)]:1}
  const go=(from,to)=>{pos=play(pos,{from,to})}
  for(let i=0;i<2;i++){
    go(56,57);go(6,5);go(57,56)
    if(i===0)go(5,6)
  }
  assert.equal(pos.repeats[key(pos.fen)],2)
  const losing=pos.turn
  assert.equal(losing,1)
  const drawing=search(pos,limits(2))
  assert.equal(play(pos,drawing.move).outcome?.reason,'同一局面が3回出現')
  assert.equal(drawing.value,0)
  // The same choice loses when the earlier positions are unknown.
  assert.ok(search({...pos,repeats:{}},limits(2)).value<-500)

  const old=at('7k/8/8/8/8/8/8/KQ6 w - - 99 80')
  assert.equal(search(old,limits(3)).value,0)
  const pawn=search(at('7k/8/8/8/8/8/P7/KQ6 w - - 99 80'),limits(3))
  assert.equal(uci(pawn.move).slice(0,2),'a2')
  assert.ok(pawn.value>500)
})

test('limits return the last finished depth, and the node limit never interrupts the first',()=>{
  const pos=at('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1')
  for(const options of [[limits(6,{nodes:1})],[limits(6,{nodes:1}),{time:1e9}]]){
    const d=search(pos,...options)
    assert.equal(d.depth,1)
    assert.equal(d.method,'search')
    assert.equal(d.reply,undefined)
    assert.deepEqual(d.move,search(pos,limits(1)).move)
    legalReply(pos,d)
  }
  const cut=search(pos,limits(20,{nodes:30000}))
  assert.ok(cut.depth>1&&cut.nodes<=30001)
  assert.deepEqual(cut.move,search(pos,limits(cut.depth)).move)
  let ticks=0
  const timed=search(pos,limits(20),{time:20,now:()=>ticks++})
  assert.ok(timed.depth>=1)
  assert.deepEqual(timed.move,search(pos,limits(timed.depth)).move)
  // A cheap first depth still finishes when no time is left at all.
  const opening=initial('chess'),late=search(opening,limits(6),{time:0})
  assert.deepEqual([late.depth,late.method,late.reply],[1,'search',undefined])
  search(pos,limits(3),{now:()=>{throw Error('The clock must not be read')}})
})

test('the clock also stops endless exchanges inside the first depth',()=>{
  // So many pieces attack each other that this depth alone takes seconds.
  for(const fen of ['8/2PnPPKQ/2b1qR2/2r3Rr/N2p4/k7/1p3Q1p/q3B3 w - - 0 60','4Q3/P2PrpP1/8/2Kn2BR/4bR2/r1N1k3/2p4p/q7 w - - 0 60']){
    const pos=at(fen)
    let clock=0
    const d=search(pos,limits(6,{nodes:1000}),{time:20,now:()=>clock++})
    assert.ok(d.nodes<=21*512,String(d.nodes))
    assert.deepEqual([d.depth,d.method,d.reply],[0,'quick',undefined])
    assert.ok(play(pos,d.move))
    assert.equal(search(pos,limits(6),{time:0}).method,'quick')
  }
})

test('every decision is legal, reproducible and explains only a completed line',()=>{
  const random=seeded(99),used=new Set()
  for(let n=0;n<=(chessStages.length-1)*interval;n+=500){
    let pos=initial('chess')
    for(let i=0;i<(n<4000?18:3)&&!pos.outcome;i++){
      const seed=1+Math.floor(random()*1e6),copy=structuredClone(pos)
      const d=profileMove(pos,n,{random:seeded(seed)})
      assert.deepEqual(d,profileMove(pos,n,{random:seeded(seed)}))
      assert.deepEqual(pos,copy)
      used.add(d.method)
      if(d.method!=='search'||d.depth<2)assert.equal(d.reply,undefined)
      const next=legalReply(pos,d)
      pos=next.outcome?next:i%2?play(next,actionOf(legalMoves(new ChessBoard().load(next.fen))[0])):next
    }
  }
  assert.ok(used.has('random')&&used.has('search'))
  assert.deepEqual([stageOf(2500,.49),stageOf(2500,.5),stageOf(3000,0)],[3,2,3])
})

// Same evaluation and quiet search, but without any window or table.
function reference(board,depth,ply,path){
  const list=new Int32Array(256),quiet=depth<=0
  if(board.insufficient()||path.slice(0,-1).includes(hash(board)))return 0
  const check=board.inCheck(),n=board.moves(list,quiet&&!check)
  let best=quiet&&!check?evaluate(board):-Infinity
  for(let i=0;i<n;i++)if(board.make(list[i])){
    best=Math.max(best,-reference(board,depth-1,ply+1,[...path,hash(board)]))
    board.unmake()
  }
  return best===-Infinity?(check?ply-mate:0):best
}
test('windows and move ordering do not change the value of a plain search',()=>{
  const random=seeded(5)
  let checked=0
  for(let g=0;g<12;g++){
    let pos=initial('chess')
    while(!pos.outcome&&pos.ply<260){
      const board=new ChessBoard().load(pos.fen),moves=legalMoves(board)
      // Long exchanges are slow without a window, so use smaller positions.
      if(pos.cells.filter(Boolean).length<=12&&pos.ply%5===0&&moves.length>1){
        const d=search(pos,limits(2),{plain:true})
        if(d.method==='search'){
          const values=moves.map(m=>{board.make(m);const v=-reference(board,1,1,[hash(new ChessBoard().load(pos.fen)),hash(board)]);board.unmake();return v})
          assert.ok(d.value===Math.max(...values),pos.fen)
          checked++
        }
      }
      pos=play(pos,actionOf(moves[Math.floor(random()*moves.length)]))
    }
  }
  assert.ok(checked>=20,String(checked))
})
