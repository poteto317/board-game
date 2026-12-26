import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,legal,score,play,Illegal,captures} from '../lib/game.ts'
const at=s=>8*(8-Number(s[1]))+'abcdefgh'.indexOf(s[0])
function run(moves, pos=initial('chess')){
  for(const m of moves)pos=play(pos,typeof m==='number'?{to:m}:{from:at(m),to:at(m.slice(2)),promotion:m[4]})
  return pos
}
test('reversi brackets in every direction, allows passes and counts the final board',()=>{
  let p=initial('reversi')
  assert.deepEqual(legal(p),[19,26,37,44])
  assert.throws(()=>play(p,{to:10}),Illegal)
  const a=play(p,{to:19})
  assert.deepEqual(score(a),[4,1]);assert.deepEqual(score(p),[2,2])
  const sample=Array(64).fill('b')
  for(const i of [18,19,20,26,28,34,35,36])sample[i]='w'
  sample[27]=''
  assert.equal(captures(sample,27,0).length,8)
  let passes=0
  while(!p.outcome){p=play(p,{to:legal(p)[0]});if(p.passed!==undefined)passes++}
  assert.ok(passes>0)
  assert.deepEqual(score(p),[19,45])
  assert.equal(p.outcome.winner,1)
})
test('gomoku uses intersections, not row wrapping; both diagonals and overlines count',()=>{
  for(const d of [1,15,14,16]){
    const line=Array.from({length:5},(_,i)=>100+i*d)
    let p=run([line[0],0,line[1],1,line[2],2,line[3],3,line[4]],initial('gomoku'))
    assert.equal(p.outcome.winner,0)
    assert.deepEqual(p.line.slice().sort((a,b)=>a-b),line)
    assert.throws(()=>play(p,{to:4}),Illegal)
  }
  assert.ok(!run([13,2,14,4,15,6,16,8,17],initial('gomoku')).outcome)
  assert.equal(run([80,1,81,2,84,3,85,6,83,9,82],initial('gomoku')).line.length,6)
  assert.throws(()=>run([112,112],initial('gomoku')),Illegal)
})
test('chess disallows wrong side and illegal moves, recognizes checkmate',()=>{
  assert.throws(()=>run(['e7e5']),Illegal)
  assert.throws(()=>run(['e2e5']),Illegal)
  const p=run(['f2f3','e7e5','g2g4','d8h4'])
  assert.equal(p.check,60);assert.equal(p.outcome.winner,1)
})
test('castling, en passant, underpromotion, stalemate and repeated positions',()=>{
  const c=run(['e2e4','e7e5','g1f3','b8c6','f1e2','g8f6','e1g1'])
  assert.equal(c.cells[61],'wr');assert.equal(c.cells[62],'wk')
  const e=run(['e2e4','a7a5','e4e5','d7d5','e5d6'])
  assert.equal(e.cells[at('d5')],'')
  const p=run(['a7a8n'],{...initial('chess'),fen:'7k/P7/8/8/8/8/8/3K4 w - - 0 1'})
  assert.equal(p.cells[0],'wn');assert.equal(p.outcome.winner,null)
  const s=run(['c7b6'],{...initial('chess'),fen:'k7/2Q5/2K5/8/8/8/8/8 w - - 0 1'})
  assert.equal(s.outcome.reason,'ステイルメイト')
  const cycle=['g1f3','g8f6','f3g1','f6g8']
  assert.equal(run([...cycle,...cycle]).outcome.winner,null)
})

