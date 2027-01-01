import test from 'node:test'
import assert from 'node:assert/strict'
import {initial,play} from '../lib/game.ts'
import {courses} from '../lib/tutorial/courses.ts'
import {explain} from '../lib/coach/explain.ts'
import {markFeedback} from '../lib/coach/go.ts'
import {coordinate,movePlaces,parts} from '../lib/places.ts'
import {decide} from '../lib/cpu/engine.ts'
import {levels} from '../lib/cpu/level.ts'

function describe(before,move,method){
  const after=play(before,move)
  const text=explain({before,move,actor:before.turn,method},after)
  return text.title+' '+text.detail
}
function lesson(kind,id){
  const l=courses[kind].find(l=>l.id===id)
  return describe(l.pos,l.answers[0])
}

test('全5種・全強さで、着手者と選択方法に合う解説と盤上の印がある',()=>{
  for(const kind of Object.keys(courses))for(const level of levels){
    let before=initial(kind)
    for(let i=0;i<6;i++){
      const {move,method}=decide(before,level,{random:()=>i/7,time:0})
      const after=play(before,move)
      const note={before,move:after.last,actor:before.turn,method}
      const explained=explain(note,after)
      const {title,detail,why}=explained
      assert(title&&detail&&why)
      assert.doesNotMatch(title+detail+why,/undefined|NaN|最善手|必ず勝/)
      assert.equal(explain({...note,method:undefined},after).why,undefined)
      assert.deepEqual(explain(note,after),explained)
      const pins=movePlaces(before,move,detail)
      if(move.to>=0)assert(pins.has(move.to))
      if(move.from!==undefined)assert(pins.has(move.from))
      for(const part of parts(before,detail))if(typeof part==='number')assert.ok(pins.has(part))
      if(['random','shortlist','flips','ranked','goPool','goShortlist','goTop','nearby','opening'].includes(method))assert.match(why,/ランダム/)
      if(method==='goShortlist')assert.match(why,/上位/)
      if(method==='goPool')assert.match(why,/すべて/)
      if(method==='quick')assert.doesNotMatch(why,/先まで読|応手を読/)
      before=after
    }
  }
})

test('リバーシの囲んだ石、方向、角、パス、最終枚数',()=>{
  const p=initial('reversi')
  const first=lesson('reversi','first')
  assert.match(first,/1枚/)
  assert.ok(first.includes(coordinate(p,27)))
  assert.match(lesson('reversi','diagonal'),/斜め/)
  const cross=initial('reversi')
  cross.cells.fill('')
  for(const i of [28,35,36])cross.cells[i]='w'
  for(const i of [29,43,45])cross.cells[i]='b'
  cross.cells[8]='w';cross.cells[9]='b'
  assert.match(describe(cross,{to:27}),/横.*縦.*斜め.*3枚/)
  p.cells.fill('b');p.cells[0]=p.cells[63]='';p.cells[1]=p.cells[62]='w'
  assert.match(describe(p,{to:0}),/パス/)
  assert.match(describe(play(p,{to:0}),{to:63}),/64/)
  p.cells[24]='';p.cells[25]='b';p.cells[26]='w'
  assert.match(describe(p,{to:0}),/角/)
  const before={...initial('reversi'),turn:1,ply:58,
    cells:[...'bbb--bwwbbbbbbwwbbbwbbwwbbbbwbwwbbwbbwwwbbwbbwwwbbbwwwwwbbbbbbbw'].map(c=>c==='-'?'':c)}
  const d=decide(before,'normal',{random:()=>.1,time:5000})
  const words=explain({before,actor:1,...d},play(before,d.move))
  assert.match(words.why,/勝敗.*石/)
  assert.doesNotMatch(words.why,/角/)
})

test('五目の列と止めた場所、残っている別の勝ち筋、飛び四と終局を見分ける',()=>{
  assert.match(lesson('gomoku','first'),/中央/)
  assert.match(lesson('gomoku','defend'),/止め|防/)
  assert.match(lesson('gomoku','win'),/5つ|五目/)
  const p=initial('gomoku')
  for(const i of [110,111,112,113])p.cells[i]='w'
  const blocked=describe(p,{to:109})
  assert.match(blocked,/止め|防/)
  assert.ok(blocked.includes(coordinate(p,114)))
  p.cells.fill('')
  for(const i of [110,111,113])p.cells[i]='b'
  const broken=describe(p,{to:114})
  assert.ok(broken.includes(coordinate(p,112)))
  assert.doesNotMatch(broken,/4つ並|4連/)
  p.cells.fill('');p.cells[7]=p.cells[22]='b'
  assert.match(describe(p,{to:37}),/縦.*3/)
})

test('囲碁で呼吸点、連結、アタリ、取り、逃げ方とコウ、連続パス、再開を区別',()=>{
  assert.match(lesson('go','first'),/呼吸点.*4/)
  assert.match(lesson('go','connect'),/つな|ひとつ/)
  assert.match(lesson('go','escape'),/助け|逃げ|アタリ/)
  assert.match(lesson('go','finish'),/2個|2つ/)
  assert.match(lesson('go','ko-return'),/コウ/)
  assert.match(lesson('go','second-pass'),/地の確認|地を確認/)
  assert.match(lesson('go','resume'),/再開/)
  const score=play(play(play(play(initial('go'),{to:0}),{to:80}),{to:-1,control:'pass'}),{to:-1,control:'pass'})
  for(const to of [0,80]){
    const action={to,control:'mark'}
    const marked=play(score,action)
    assert.match(markFeedback(marked,action),to===0?/白の取った石/:/黒の取った石/)
  }
  const p=initial('go')
  p.cells[0]='w'
  assert.match(describe(p,{to:1}),/アタリ/)
  p.cells[1]='b'
  assert.doesNotMatch(describe(p,{to:9}),/コウ/)
  const q=initial('go')
  q.cells[1]='w'
  assert.match(describe(q,{to:0}),/取られ|アタリ/)
  for(const n of [9,13,19]){
    const r=initial('go',n)
    const star=(n===9?2:3)*(n+1)
    assert.match(describe(r,{to:star}),/隅/)
  }
})

test('相手や自分という呼び方で読み手と着手者を混同しない',()=>{
  const p=initial('reversi'),move={to:19},after=play(p,move)
  for(const method of ['random',undefined]){
    const {title,detail}=explain({before:p,actor:0,move,method},after)
    assert.doesNotMatch(title+detail,/自分|味方|相手/)
    assert.ok(detail.includes(method?'CPU':'あなた'))
  }
})

test('囲碁の強いCPUでも調べた返しが見つからないときは、返しを比較したと言わない',()=>{
  const p=initial('go')
  p.cells.fill('b')
  for(const i of [0,40,80])p.cells[i]=''
  p.cells[31]='w'
  const d=decide(p,'hard',{random:()=>.5})
  assert.equal(d.method,'goReply')
  assert.equal(d.move.to,40)
  assert.equal(d.reply,undefined)
  const {why}=explain({before:p,actor:p.turn,...d},play(p,d.move))
  assert.equal(why,'この手の利点を、ほかの候補と比べて選びました。')
  assert.doesNotMatch(why,/比較|比べました/)
})

test('中央に打っても両端をふさがれた列は伸ばせない',()=>{
  let p=initial('gomoku')
  assert.match(describe(p,{to:112}),/4方向/)
  for(const to of [111,110,113,114])p=play(p,{to})
  const words=describe(p,{to:112})
  assert.match(words,/横に3個.*両端には打てません/)
  assert.doesNotMatch(words,/4方向/)
})

test('五目が同時に複数できたら盤上で光る列を解説する',()=>{
  let p=initial('gomoku')
  for(const to of [109,79,110,81,111,83,113,85,82,99,97,101,127,125,142,143,157,159])p=play(p,{to})
  assert.deepEqual(play(p,{to:112}).line,[109,110,111,112,113])
  assert.match(describe(p,{to:112}),/横に5個/)
  for(const [step,label] of [[15,'縦'],[16,'右下がりの斜め'],[-14,'右上がりの斜め']]){
    const q=initial('gomoku')
    for(const distance of [-2,-1,1,2,3])q.cells[112+distance*step]='b'
    assert.match(describe(q,{to:112}),new RegExp(label+'に6個'))
  }
})
