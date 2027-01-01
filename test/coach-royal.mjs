import test from 'node:test'
import assert from 'node:assert/strict'
import {Chess} from 'chess.js'
import {chessCells,initial,play} from '../lib/game.ts'
import {courses} from '../lib/tutorial/courses.ts'
import {explain} from '../lib/coach/explain.ts'
import {movePlaces,parts} from '../lib/places.ts'

function describe(before,action){
  const after=play(before,action)
  const move=action.control?action:after.last
  const {title,detail}=explain({before,move,actor:before.turn},after)
  assert(title&&detail)
  assert.doesNotMatch(title+detail,/undefined|NaN/)
  const pins=movePlaces(before,move,detail)
  for(const part of parts(before,detail))if(typeof part==='number')assert(pins.has(part))
  return title+' '+detail
}
function lesson(kind,id){
  const l=courses[kind].find(l=>l.id===id)
  return describe(l.pos,l.answers[0])
}
test('全駒と特殊手の例図を実際に動かしてから説明できる',()=>{
  for(const kind of ['chess','shogi'])for(const l of courses[kind]){
    for(const a of l.answers||[])describe(l.pos,a)
  }
})

test('チェスはポーンで開く道、特殊な取り方と昇格、チェックの受け方・詰みを説明',()=>{
  assert.match(lesson('chess','double'),/ビショップ|クイーン/)
  assert.match(lesson('chess','capture'),/取/)
  assert.match(lesson('chess','knight'),/中央/)
  assert.match(lesson('chess','castle'),/キャスリング.*ルーク/)
  assert.match(lesson('chess','en-passant'),/アンパッサン/)
  assert.match(lesson('chess','promote'),/昇格/)
  assert.match(lesson('chess','escape'),/チェック/)
  assert.match(lesson('chess','interpose'),/遮|さえぎ|間に/)
  assert.match(lesson('chess','mate'),/チェックメイト/)
})

test('将棋は角道、成り・強制成り、駒打ち、取った成駒の扱い、王手と合駒、詰みを説明',()=>{
  assert.match(describe(initial('shogi'),{from:56,to:47}),/角/)
  assert.match(lesson('shogi','promote'),/と金/)
  assert.match(lesson('shogi','forced'),/必ず|行き場|動けな/)
  assert.match(lesson('shogi','capture-promoted'),/歩.*持ち駒|持ち駒.*歩/)
  assert.match(lesson('shogi','drop'),/持ち駒|打/)
  assert.match(lesson('shogi','escape'),/王手/)
  assert.match(lesson('shogi','block'),/遮|さえぎ|間に/)
  assert.match(lesson('shogi','mate'),/詰み/)
})

test('すぐに取り返せる場合だけ場所を示し、キングの前から動けない駒は除く',()=>{
  const p=initial('chess')
  const capture='4k3/3pr3/1N6/8/8/8/8/K2RR3 w - - 0 1'
  const move={from:17,to:11}
  for(const pinned of [true,false]){
    p.fen=pinned?capture:capture.replace('K2RR3','K2R4')
    p.cells=chessCells(new Chess(p.fen))
    const text=describe(p,move)
    if(pinned)assert.doesNotMatch(text,/取り返せ|取り返され/)
    else assert.match(text,/取り返せ|取り返され/)
  }
})

test('入玉宣言では直前の着手と混同せず点数と勝敗の条件を伝える',()=>{
  const p=initial('shogi')
  p.cells.fill('')
  p.cells[4]='bk';p.cells[76]='wk'
  for(let i=9;i<19;i++)p.cells[i]='bp'
  p.shogi.hands[0]={r:2,b:1}
  const action={control:'declare',to:-1}
  assert.match(describe(p,action),/入玉.*25点.*引き分け/)
  p.shogi.hands[0]={r:2,b:2,g:1}
  assert.match(describe(p,action),/入玉.*31点.*勝ち/)
})

test('チェスの先読みは評価に誤差を加えることも伝え、将棋の説明は変えない',()=>{
  const why=(kind,move)=>{
    const before=initial(kind)
    return explain({before,move,actor:0,method:'search'},play(before,move)).why
  }
  assert.match(why('chess',{from:52,to:36}),/先を読んで.*ランダムな誤差.*最善の手とは限りません/)
  assert.equal(why('shogi',{from:60,to:51}),'先を読み、駒の損得や王の守りを比べました。')
})
