import assert from 'node:assert/strict'
import test from 'node:test'
import {GoBoard} from '../lib/cpu/goBoard.ts'
import {Dice,playout} from '../lib/cpu/goPlayout.ts'
import {shaped} from '../lib/cpu/goShapes.ts'
import {countGo,goLegal,komi} from '../lib/go.ts'
import {initial,play} from '../lib/game.ts'
import {diagram,games,seeded} from './go-positions.mjs'

const load=pos=>new GoBoard(pos.go.n).load(pos.cells,pos.turn,pos.go.captures).forbid(pos.last?.to??-1,pos.go.previous)
const cells=b=>[...b.shape.points].map(p=>['','b','w'][b.color[p]])
// Chains and liberties found by walking over the board.
function chain(b,p){
  const {w}=b.shape,stones=new Set([p]),open=new Set()
  for(const q of stones)for(const d of [1,-1,w,-w]){
    if(b.color[q+d]===b.color[p])stones.add(q+d)
    else if(!b.color[q+d])open.add(q+d)
  }
  return {stones,open}
}

test('legal moves, captures and ko agree with the rules on every board size',()=>{
  let kos=0,captures=0
  for(const [size,count] of [[9,12],[13,3],[19,1]]){
    let moving
    for(const {pos,legal} of games(size,count)){
      const fresh=load(pos),{points}=fresh.shape
      assert.deepEqual([...points.keys()].filter(i=>fresh.legal(points[i])),legal)
      if(fresh.ko)kos++
      // The board that is updated move by move must be the same.
      if(!pos.ply)moving=load(pos)
      else{
        const taken=moving.play(pos.last.control?0:points[pos.last.to])
        if(taken)captures++
      }
      assert.deepEqual(cells(moving),pos.cells)
      assert.deepEqual([moving.ko,moving.turn,moving.lead,moving.openCount],[fresh.ko,fresh.turn,fresh.lead,fresh.openCount])
    }
  }
  assert.ok(kos>20&&captures>200,kos+' '+captures)
})

test('atari and liberties agree with counting them on the board',()=>{
  let n=0
  for(const {pos,legal} of games(9,6,3)){
    const b=load(pos)
    for(const p of b.shape.points)if(b.color[p]){
      const {open,stones}=chain(b,p)
      assert.equal(b.atari(p),open.size===1?[...open][0]:0)
      assert.equal(b.stones[b.head[p]],stones.size)
    }
    for(const i of legal){
      const p=b.shape.points[i],next=new GoBoard(9).copy(b)
      next.play(p)
      // Captures by a distant stone of the same enemy chain are included.
      assert.equal(b.breath(p,2),Math.min(2,chain(next,p).open.size),'ply '+pos.ply+' at '+i)
      n++
    }
  }
  assert.ok(n>5000)
})

test('a single stone cannot be taken back at once, but two stones can',()=>{
  const ko=play(diagram([
    '.........','..XO.....','.X.XO....','..XO.....','.........','.........','.........','.........','.........'],1),{to:20})
  const b=load(ko)
  assert.ok(b.ko&&!b.legal(b.ko))
  assert.ok(!goLegal(ko).includes(b.shape.index[b.ko]))
  // A move elsewhere lifts the ban.
  const later=play(ko,{to:80}),again=play(later,{to:79})
  assert.ok(goLegal(again).includes(21)&&load(again).legal(b.shape.points[21]))
  const corner=diagram(['.XO......','XXO......','OO.......','.........','.........','.........','.........','.........','.........'])
  assert.equal(load(corner).legal(12),false)
})

test('the score of a finished board equals the score of the game',()=>{
  const pos=diagram([
    '.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O'],0)
  pos.go.captures=[3,5]
  const b=load(pos),[black,white]=countGo(pos).totals
  assert.equal(b.area()-b.lead-komi,black-white)
})

test('playouts always end, keep eyes and return to the same start',()=>{
  const dice=new Dice().seed(seeded(4))
  for(const size of [9,13,19]){
    const start=load(initial('go',size)),b=new GoBoard(size)
    for(let i=0;i<30;i++){
      b.copy(start)
      playout(b,dice)
      for(const p of b.shape.points)if(!b.color[p])assert.ok(b.eye(p,1)||b.eye(p,2)||!b.legal(p)||b.openCount>0)
    }
    assert.deepEqual(cells(start),cells(load(initial('go',size))))
  }
  // Three kos at once can repeat for ever without a limit on the moves.
  const loop=load(diagram([
    '.XO.XO.XO','XO.XO.XO.','XXXXXXXXX','.X.X.X.X.','XXXXXXXXX','OOOOOOOOO','.O.O.O.O.','OOOOOOOOO','.O.O.O.O.']))
  let moves=0
  const b=new GoBoard(9),step=b.play.bind(b)
  b.play=p=>{moves++;return step(p)}
  for(let i=0;i<200;i++){moves=0;b.copy(loop);playout(b,dice);assert.ok(moves<=243)}
})

test('local shapes are the same for both colours',()=>{
  for(const {pos} of games(9,2,11)){
    const a=load(pos),b=load({...pos,turn:1-pos.turn,cells:pos.cells.map(c=>c==='b'?'w':c==='w'?'b':'')})
    for(const p of a.shape.points)if(!a.color[p])assert.equal(shaped(a,p),shaped(b,p))
  }
})
