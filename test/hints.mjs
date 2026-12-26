import test from 'node:test'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'
import {reviewDisks} from '../lib/review/reversi.ts'
import {reviewFive} from '../lib/review/gomoku.ts'
import {reviewGo} from '../lib/review/go.ts'
import {royalReviewer} from '../lib/review/royal.ts'
import {flagged} from '../lib/review/types.ts'
import {initial,games,play,legal} from '../lib/game.ts'
import {hintLine,hintName} from '../lib/hint/types.ts'
import {suggest} from '../lib/hint/suggest.ts'
const move=a=>typeof a==='number'?{to:a}:Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a
const position=(k,actions=[],n)=>actions.reduce((p,a)=>play(p,move(a)),initial(k,n))
const shogi=[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12]]

const pass={to:-1,control:'pass'}
function inspect(p){
  const before=structuredClone(p)
  const advice=suggest(p)
  assert.deepEqual(suggest(structuredClone(p)),advice,'advice cannot depend on the level or random choices')
  const {frames,moves}=hintLine(p,advice)
  assert.ok(advice.goal&&advice.reason.length>=10)
  assert.doesNotMatch(advice.goal+advice.reason,/NaN|null|undefined/)
  assert.equal(frames.length,moves.length+1)
  assert.ok(!advice.follow||advice.reply)
  let branch=p
  for(const [i,a] of moves.entries()){
    assert.deepEqual(frames[i],branch)
    assert.ok(hintName(branch,a))
    assert.doesNotMatch(hintName(branch,a),/NaN|null|undefined/)
    branch=play(branch,a)
    assert.deepEqual(branch,frames[i+1])
  }
  assert.deepEqual(p,before,'a hint or preview changed the match')
  if(!advice.move.control){
    const review=({reversi:reviewDisks,gomoku:reviewFive,go:reviewGo}[p.kind]??royalReviewer())(p,frames[1])
    assert.ok(!flagged(review),'postgame analysis contradicts the tip: '+review.title)
  }
  return advice
}
for(const kind of games)test(kind+' has legal, explained hints on both sides without changing the saved position',()=>{
  let p=initial(kind)
  for(let i=0;i<4;i++){
    assert.equal(p.turn,i%2)
    const advice=inspect(p)
    assert.ok(advice.reply)
    p=play(p,advice.move)
  }
})

test('Reversi compares real mobility and warns about losing a corner',()=>{
  const p=position('reversi',[19,18])
  const advice=inspect(p)
  assert.equal(advice.move.to,26)
  assert.equal(legal(play(p,advice.move)).length,2)
  assert.match(advice.reason,/2か所/)
  const risk=inspect(position('reversi',[19,18,17,9]))
  assert.match(risk.reason,/角/)
  assert.equal(risk.move.to,26)
})
test('Reversi proves the final margin and handles playing twice after an automatic pass',()=>{
  let p=initial('reversi')
  for(let i=0;i<54;i++){
    const moves=legal(p)
    p=play(p,{to:moves[(i*7)%moves.length]})
  }
  const advice=inspect(p)
  assert.equal(advice.move.to,42)
  assert.match(advice.reason,/18石差で勝ち/)
  p=initial('reversi')
  while(p.ply<26)p=play(p,{to:legal(p)[0]})
  const again=inspect(p)
  const after=play(p,again.move)
  assert.equal(after.turn,p.turn)
  assert.match(again.reason,/パス/)
  assert.ok(again.reply)
  while(!p.outcome)p=play(p,{to:legal(p)[0]})
  assert.throws(()=>suggest(p))
})
test('Gomoku fills a broken four, detects both ends, and previews the real winning follow-up',()=>{
  const defence=inspect(position('gomoku',[0,30,1,45,3,68,4]))
  assert.equal(defence.move.to,2)
  assert.match(defence.reason,/C15/)
  const p=position('gomoku',[112,127,111,126,113,128])
  const advice=inspect(p)
  assert.ok(advice.follow)
  assert.notEqual(advice.reply.to,advice.follow.to)
  assert.ok(advice.reason.includes(hintName(p,advice.reply)))
  assert.ok(advice.reason.includes(hintName(p,advice.follow)))
  const {frames}=hintLine(p,advice)
  assert.equal(frames.at(-1).outcome.winner,p.turn)
  assert.equal(play(frames[1],{to:advice.follow.to}).outcome,undefined)
  assert.equal(inspect(frames[2]).reply,undefined)
  assert.throws(()=>suggest(frames.at(-1)))
})
test('Go explains captures and extensions at all sizes, including when the CPU just passed',()=>{
  for(const n of [9,13,19]){
    const a=inspect(position('go',[1,0],n))
    assert.equal(a.move.to,n)
    assert.match(a.reason,/1個/)
    const b=inspect(position('go',[1,0,n*3+3],n))
    assert.equal(b.move.to,n)
    assert.match(b.reason,/呼吸点.*1か所から2か所/)
    const c=inspect(position('go',[1,0,pass],n))
    assert.equal(c.move.to,n)
  }
})
test('Go respects ko, scoring and a legal pass when the whole board is settled',()=>{
  const ko=position('go',[1,10,9,2,19,12,80,20,11])
  assert.ok(!legal(ko).includes(10))
  assert.notEqual(inspect(ko).move.to,10)
  assert.throws(()=>suggest(position('go',[pass,pass])))
  const settled=initial('go')
  settled.cells.fill('b')
  settled.cells[0]=settled.cells[80]=''
  settled.ply=110
  const advice=inspect(settled)
  assert.deepEqual(advice.move,pass)
  assert.ok(hintLine(settled,advice).frames.at(-1).go.review)
})
test('Chess finds mate, gets out of check and protects a queen under attack',()=>{
  const p=position('chess',[[53,45],[12,28],[54,38]])
  const h=inspect(p)
  assert.deepEqual(h.move,{from:3,to:39})
  assert.match(h.goal,/チェックメイト/)
  assert.equal(h.reply,undefined)
  const mate=play(p,h.move)
  assert.equal(mate.outcome.winner,1)
  assert.throws(()=>suggest(mate))
  const checked=position('chess',[[52,36],[13,21],[59,31]])
  assert.equal(checked.check,4)
  assert.equal(play(checked,inspect(checked).move).check,undefined)
  const queen=inspect(position('chess',[[52,36],[12,28],[59,31],[14,22]]))
  assert.equal(queen.move.from,31)
  assert.match(queen.reason,/g6.*クイーン|クイーン.*g6/)
})
function chess(fen){
  const game=new Chess(fen)
  return {...initial('chess'),fen,ply:56,turn:game.turn()==='w'?0:1,cells:game.board().flat().map(p=>p?p.color+p.type:'')}
}
test('Chess explains promotion, castling and en passant with the correct capture square',()=>{
  const p=chess('7k/P7/3K4/8/8/8/8/8 w - - 0 40')
  const promotion=inspect(p)
  assert.equal(promotion.move.promotion,'q')
  assert.match(hintName(p,promotion.move),/クイーン/)
  const castle=chess('4k3/8/8/8/8/8/8/4K2R w K - 0 40')
  assert.equal(hintName(castle,{from:60,to:62}),'キング e1 → g1（キャスリング）')
  const ep=chess('8/8/4k3/1Pp5/8/3K4/8/8 w - c6 0 41')
  const tip=inspect(ep)
  assert.equal(tip.move.to,18)
  assert.match(tip.reason,/c5/)
  assert.match(tip.reason,/アンパッサン/)
})
test('Shogi names the right gold in hand and explains the single-move mate and legal check evasion',()=>{
  const p=position('shogi',shogi)
  const h=inspect(p)
  assert.deepEqual(h.move,{drop:'g',to:13})
  assert.equal(hintName(p,h.move),'5二金打')
  assert.match(h.goal,/詰み/)
  assert.equal(h.reply,undefined)
  assert.equal(p.shogi.hands[0].g,1)
  assert.equal(play(p,h.move).outcome.winner,0)
  const checked=position('shogi',shogi.slice(0,-1))
  assert.equal(checked.check,13)
  assert.match(inspect(checked).reason,/王手/)
})
test('Shogi distinguishes declining promotion and makes the bishop recapture explicit',()=>{
  const p=position('shogi',shogi.slice(0,2))
  assert.match(hintName(p,{from:64,to:16}),/不成/)
  assert.match(hintName(p,{from:64,to:16,promotion:'+'}),/角成/)
  const h=inspect(p)
  assert.equal(h.move.to,16)
  assert.equal(h.reply.to,h.move.to)
  assert.match(h.reason,/取り返|取り合い|交換/)
})
test('Shogi can declare a winning entering king without placing a piece',()=>{
  const p=initial('shogi')
  p.cells.fill('')
  p.cells[4]='bk';p.cells[76]='wk'
  for(const i of [0,1,2,3,5,6,7,8,10,16])p.cells[i]='bp'
  p.shogi.hands[0]={...p.shogi.hands[0],r:2,b:2,g:1}
  const h=inspect(p)
  assert.equal(h.move.control,'declare')
  assert.equal(hintName(p,h.move),'入玉宣言')
  assert.equal(play(p,h.move).outcome.winner,0)
})

test('Shogi checks escaping a threatened gold even when many drops rank higher',()=>{
  // The gold on 4二 can move to 3二, beyond the normal 32-candidate limit.
  const p=initial('shogi')
  p.turn=1
  p.ply=107
  p.cells=[
    'wl wn wn wg -- -- wk -- wl',
    '-- -- ws wl -- wg -- wb --',
    '-- wg -- wp wp wp -- ws wp',
    'wp -- -- -- bn -- -- -- --',
    'wg -- wR bp -- -- bp br --',
    '-- -- -- -- bp -- wn -- bp',
    '-- -- -- bs -- -- -- -- wB',
    'bs -- bp -- -- -- -- -- --',
    '-- -- bk -- -- wL -- -- --'
  ].join(' ').split(' ').map(c=>c==='--'?'':c)
  p.shogi.hands[0].p=1
  p.shogi.hands[1].p=7
  const hint=inspect(p)
  assert.deepEqual(hint.move,{from:14,to:15})
  assert.match(hint.reason,/金将/)
})
