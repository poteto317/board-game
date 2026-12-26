import test from 'node:test'
import assert from 'node:assert/strict'
import {countGo} from '../lib/go.ts'
import {declarePoints,shogiPromotion} from '../lib/shogi.ts'
import { initial,play,legal,Illegal } from '../lib/game.ts'

const ctrl=(control,to=-1)=>({control,to})
function goBoard(black,white,turn=0){
  const p=initial('go',9)
  black.forEach(i=>p.cells[i]='b')
  white.forEach(i=>p.cells[i]='w')
  p.turn=turn
  return p
}
const pass=ctrl('pass'),OK=ctrl('accept')
test('Go supports the three boards and refuses illegal sizes',()=>{
  for(const n of [9,13,19]){
    const p=initial('go',n)
    assert.equal(p.cells.length,n*n)
    assert.equal(p.go.n,n)
    const edge=play(p,{to:n*n-1})
    assert.throws(()=>play(edge,{to:n*n-1}),Illegal)
    assert.throws(()=>play(edge,{to:n*n}),Illegal)
  }
  assert.equal(initial('go').go.n,9)
  assert.throws(()=>initial('go',11),Illegal)
})
test('Go captures connected stones, checks liberties and does not wrap at an edge',()=>{
  const p=goBoard([9,10],[0,1,8])
  const a=play(p,{to:2})
  assert.deepEqual(a.go.captures,[2,0])
  assert.equal(a.cells[0]+a.cells[1],'')
  assert.equal(a.cells[8],'w')
  assert.equal(p.cells[0],'w')
  assert.throws(()=>play(goBoard([1,9],[],1),{to:0}),Illegal)
  assert.doesNotThrow(()=>play(goBoard([2,10,18],[1,9]),{to:0}))
  const both=play(goBoard([2,10,18],[1,9]),{to:0})
  assert.deepEqual(both.go.captures,[2,0])
})
test('Go forbids taking a ko back immediately but permits a later recapture',()=>{
  const p=goBoard([1,9,19],[10,2,12,20])
  const a=play(p,{to:11})
  assert.equal(a.cells[10],'')
  assert.throws(()=>play(a,{to:10}),Illegal)
  const b=play(play(a,{to:80}),{to:78})
  assert.equal(play(b,{to:10}).cells[11],'')
})
test('Go requires agreement to finish, clears agreement on edits, and resumes with the other side',()=>{
  const p=goBoard([1,9,10],[70,71,79])
  const stopped=play(play(p,pass),pass)
  assert.ok(stopped.go.review)
  assert.throws(()=>play(stopped,{to:13}),Illegal)
  const one=play(stopped,OK,1)
  assert.deepEqual(one.go.review.agreed,[1])
  assert.throws(()=>play(one,OK,1),Illegal)
  const edited=play(one,ctrl('mark',1),0)
  assert.deepEqual(edited.go.review.dead.slice().sort((a,b)=>a-b),[1,9,10])
  assert.deepEqual(edited.go.review.agreed,[])
  assert.deepEqual(play(edited,ctrl('mark',9),1).go.review.dead,[])
  const back=play(edited,ctrl('resume'),0)
  assert.equal(back.turn,1)
  assert.equal(back.go.review,undefined)
  assert.deepEqual(back.cells,p.cells)
  const end=play(one,OK,0)
  assert.equal(end.outcome.winner,1)
  assert.throws(()=>play(end,pass),Illegal)
  assert.equal(play(play(stopped,OK),OK).outcome.winner,1)
})
const sq=s=>(s.charCodeAt(1)-97)*9+9-Number(s[0])
const move=m=>({from:sq(m),to:sq(m.slice(2)),...(m[4]?{promotion:m[4]}:{})})
const shogi=(moves,first=initial('shogi'))=>moves.reduce((p,m)=>play(p,typeof m==='string'?move(m):m),first)
function puzzle(board,turn=0){
  const p=initial('shogi')
  p.cells.fill('')
  for(const [at,piece] of Object.entries(board))p.cells[sq(at)]=piece
  p.turn=turn
  p.shogi.history=[];p.shogi.checks=''
  return p
}
test('Shogi starts in standard orientation with 30 legal moves',()=>{
  const p=initial('shogi')
  assert.equal(p.cells.length,81)
  assert.equal(p.cells[sq('8h')],'bb')
  assert.equal(p.cells[sq('2h')],'br')
  assert.equal(p.cells[sq('8b')],'wr')
  assert.equal(p.cells[sq('2b')],'wb')
  assert.equal(p.cells.reduce((n,_,i)=>n+legal(p,i).length,0),30)
  assert.throws(()=>shogi(['7g7e']),Illegal)
  assert.throws(()=>shogi(['3c3d']),Illegal)
})
test('Shogi exchanges bishops, reverts a promoted capture, and permits legal drops',()=>{
  const a=shogi(['7g7f','3c3d','8h2b+'])
  assert.equal(a.cells[sq('2b')],'bB')
  assert.equal(a.shogi.hands[0].b,1)
  const b=shogi(['3a2b'],a)
  assert.equal(b.shogi.hands[1].b,1)
  const c=play(b,{drop:'b',to:sq('5e')})
  assert.equal(c.cells[sq('5e')],'bb')
  assert.equal(c.shogi.hands[0].b,0)
  assert.equal(b.shogi.hands[0].b,1)
  assert.throws(()=>play(b,{drop:'b',to:sq('5e'),promotion:'+'}),Illegal)
  assert.throws(()=>play(b,{drop:'b',to:sq('2b')}),Illegal)
})
test('Shogi enforces compulsory promotion, pins, checks, double pawns and immobile drops',()=>{
  const p=puzzle({'5i':'bk','5a':'wr','9a':'wk','5h':'bg','3b':'bp','8f':'bP'})
  p.shogi.hands[0]={p:1,l:1,n:1}
  assert.throws(()=>shogi(['5h4h'],p),Illegal)
  assert.equal(shogi(['3b3a'],p).cells[sq('3a')],'bP')
  assert.throws(()=>shogi(['5h5g+'],p),Illegal)
  for(const [piece,s] of [['p','3d'],['n','7b'],['l','7a'],['p','2a']])assert.throws(()=>play(p,{drop:piece,to:sq(s)}),Illegal)
  assert.doesNotThrow(()=>play(p,{drop:'p',to:sq('8g')}))
  const checked=puzzle({'5i':'bk','5a':'wr','9a':'wk','7g':'bp'})
  checked.shogi.hands[0].s=1
  assert.throws(()=>shogi(['7g7f'],checked),Illegal)
  assert.doesNotThrow(()=>play(checked,{drop:'s',to:sq('5e')}))
})
test('Shogi forbids pawn drop mate but permits a mating gold drop',()=>{
  const p=puzzle({'9i':'bk','5a':'wk','4a':'wl','6a':'wl','4b':'wp','6b':'wp','5c':'bg'})
  p.shogi.hands[0]={p:1,g:1}
  assert.throws(()=>play(p,{to:sq('5b'),drop:'p'}),Illegal)
  const q=play(p,{to:sq('5b'),drop:'g'})
  assert.equal(q.outcome.winner,0)
  assert.equal(q.check,sq('5a'))
  p.cells[sq('5c')]=''
  assert.doesNotThrow(()=>play(p,{to:sq('5b'),drop:'p'}))
})
test('Shogi repeated positions include the side and hands',()=>{
  const cycle=['5i5h','5a5b','5h5i','5b5a']
  assert.equal(shogi([...cycle,...cycle,...cycle]).outcome.winner,null)
})


test('Go scores a captured prisoner and a dead stone, and permits neutral seki points',()=>{
  const p=goBoard([1,9,10,11,19],[70,71,79])
  p.go.captures=[1,2]
  const r=play(play(p,pass),pass)
  assert.deepEqual(countGo(r).territory,[1,1])
  const seki=play(r,ctrl('mark',0))
  assert.deepEqual(countGo(seki).territory,[0,1])
  assert.deepEqual(countGo(seki).totals,[1,9.5])
  const alive=play(seki,ctrl('mark',0))
  assert.deepEqual(countGo(alive).totals,[2,9.5])
  const corrected=play(r,ctrl('mark',79))
  assert.deepEqual(countGo(corrected).prisoners,[4,2])
  assert.deepEqual(countGo(r).prisoners,[1,2])
  assert.throws(()=>play(r,ctrl('mark',31)),Illegal)
  assert.throws(()=>play(p,pass,1),Illegal)
  assert.throws(()=>play(p,OK),Illegal)
})
test('Go supports long sequences and resets successive pass count after a move',()=>{
  let p=initial('go',19)
  p=play(p,pass)
  p=play(p,{to:180})
  assert.equal(p.go.passes,0)
  p=play(p,pass)
  assert.equal(p.go.passes,1)
  assert.equal(p.go.review,undefined)
  const q=play(p,pass)
  const s=play(q,OK)
  const marked=play(s,ctrl('mark',180))
  assert.equal(marked.go.review.agreed.length,0)
  assert.equal(countGo(marked).totals[0],1)
  assert.equal(countGo(marked).totals[1],6.5)
})
test('A perpetual checking cycle loses for the checking side, including when the first position is checked',()=>{
  const cycle=['4b5b','5a4a','5b4b','4a5a']
  const p=puzzle({'9i':'bk','5a':'wk','4b':'br'})
  const end=shogi([...cycle,...cycle,...cycle],p)
  assert.deepEqual(end.outcome,{winner:1,reason:'連続王手の千日手'})
  const q=puzzle({'9i':'bk','5a':'wk','5b':'br'},1)
  const rotated=cycle.slice(1).concat(cycle[0])
  assert.deepEqual(shogi([...rotated,...rotated,...rotated],q).outcome,end.outcome)
})
test('Entering king declaration uses only camp material and hands',()=>{
  const p=puzzle({'9i':'wk','5a':'bk','3a':'bg','6a':'bl','8a':'bR','2b':'bb','3b':'bp','7b':'bg','5b':'bs','6b':'bl','7c':'bn','8c':'bs','1g':'br'})
  assert.equal(declarePoints(p),0)
  assert.throws(()=>play(p,ctrl('declare')),Illegal)
  p.shogi.hands[0]={b:1,p:1}
  assert.equal(declarePoints(p),24)
  assert.equal(play(p,ctrl('declare')).outcome.winner,null)
  p.shogi.hands[0].p=8
  assert.equal(declarePoints(p),31)
  assert.equal(play(p,ctrl('declare')).outcome.winner,0)
  p.cells[sq('5b')]='wr'
  assert.equal(declarePoints(p),0)
})
test('A full shogi game ends on a mating gold drop',()=>{
  const p=shogi(['7g7f','3c3d','8h2b+','5a5b','2b3a','6a7b','3a4a','5b6b',{drop:'g',to:sq('5b')}])
  assert.deepEqual(p.outcome,{winner:0,reason:'詰み'})
  assert.equal(p.ply,9)
  assert.throws(()=>play(p,{to:20,drop:'p'}),Illegal)
})
test('Shogi legal move totals on the first 3 plies',()=>{
  function count(p,depth){
    let n=0
    for(let i=0;i<81;i++){
      const options=legal(p,i)
      for(const to of options){
        const choices=shogiPromotion(p,i,to)==='choice'?[undefined,'+']:[undefined]
        for(const promotion of choices)n+=depth===1?1:count(play(p,{from:i,to,promotion}),depth-1)
      }
    }
    return n
  }
  const p=initial('shogi')
  assert.equal(count(p,2),900)
  assert.equal(count(p,3),25470)
})
