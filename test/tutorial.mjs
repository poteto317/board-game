import assert from 'node:assert/strict'
import test from 'node:test'
import {Chess} from 'chess.js'
import {Illegal,games,play,legal} from '../lib/game.ts'
import {countGo} from '../lib/go.ts'
import {shogiDrops,shogiPromotion} from '../lib/shogi.ts'
import {courses} from '../lib/tutorial/courses.ts'
import {firstOpen,toSummary,validProgress} from '../lib/tutorial/progress.ts'
import {completeLesson,readDone} from '../lib/tutorial/storage.ts'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {judge} from '../lib/tutorial/model.ts'

const get=(kind,id)=>{
  const lesson=courses[kind].find(l=>l.id===id)
  assert.ok(lesson,kind+' '+id)
  return lesson
}
const result=(kind,id)=>{
  const l=get(kind,id)
  return judge(l,l.answers[0]).pos
}
test('5ゲームの範囲と基本駒ごとの実演',()=>{
  assert.equal(courses.reversi.length,3)
  assert.equal(courses.gomoku.length,3)
  for(const kind of ['chess','shogi','go']){
    assert.ok(courses[kind].length>=15)
    assert.ok(courses[kind].some(l=>l.solo&&l.answers))
    assert.ok(new Set(courses[kind].map(l=>l.chapter)).size>=3)
  }
  for(const [kind,pieces] of [['chess','kqrbnp'],['shogi','krbgsnlpPRB']]){
    const moved=courses[kind].flatMap(l=>l.answers?.map(a=>l.pos.cells[a.from]?.[1])??[])
    for(const p of pieces)assert.ok(moved.includes(p),kind+' '+p)
  }
})
for(const kind of games){
  test(kind+' の全課題・全正解で対局と同じ変化を再現し、選択肢の誤答は個別に説明する',()=>{
    const ids=new Set()
    for(const l of courses[kind]){
      const original=structuredClone(l)
      assert.equal(l.pos.kind,kind)
      assert.match(l.id,/^[a-z][a-z0-9-]{0,39}$/)
      assert.equal(ids.has(l.id),false,l.id)
      ids.add(l.id)
      for(const t of [l.chapter,l.title,l.task,l.explain,l.success])assert.ok(t?.trim(),l.id)
      for(const i of l.focus||[])assert.ok(Number.isInteger(i)&&i>=0&&i<l.pos.cells.length,l.id)
      if(l.answers){
        assert.ok(l.answers.length>0)
        for(const a of l.answers){
          const reply=judge(l,a)
          assert.ok(reply.ok,l.id+' '+reply.message)
          assert.deepEqual(reply.pos,play(l.pos,a))
          assert.equal(reply.message,l.success)
        }
        assert.equal(judge(l,0).ok,false)
      }else{
        assert.ok(l.choices.length>=2)
        assert.equal(l.choices.filter(c=>!c.reason).length,1)
        for(const [i,c] of l.choices.entries()){
          const reply=judge(l,i)
          assert.ok(c.text)
          assert.equal(reply.ok,!c.reason)
          assert.equal(reply.message,c.reason||l.success)
          assert.equal(reply.pos,l.pos)
        }
        assert.equal(judge(l,-1).ok,false)
        assert.equal(judge(l,{to:0}).ok,false)
      }
      assert.deepEqual(l,original,l.id)
    }
  })
}
test('他の合法手と反則は区別してフィードバックし、盤を変えない',()=>{
  const l=get('chess','first')
  const different=judge(l,{from:48,to:40}),illegal=judge(l,{from:48,to:24})
  assert.ok(legal(l.pos,48).includes(40))
  assert.throws(()=>play(l.pos,{from:48,to:24}),Illegal)
  assert.match(different.message,/選べます/)
  assert.notEqual(different.message,illegal.message)
  for(const reply of [different,illegal]){assert.equal(reply.ok,false);assert.equal(reply.pos,l.pos)}
})
test('短いコースは挟んだ結果と五連の勝利を見せる',()=>{
  assert.deepEqual(result('reversi','first').flips,[27])
  const diag=get('reversi','diagonal'),move=diag.answers[0]
  assert.ok([7,9].includes(Math.abs(move.to-result('reversi','diagonal').flips[0])))
  const block=result('gomoku','defend')
  assert.equal(block.outcome,undefined)
  assert.ok(legal(block).every(to=>!play(block,{to}).outcome))
  assert.equal(result('gomoku','win').line.length,5)
  assert.equal(result('gomoku','win').outcome.winner,0)
})
test('チェス例図では手番でない側のキングが攻撃されていない',()=>{
  for(const {pos,id} of courses.chess){
    const g=new Chess(pos.fen)
    const their=pos.turn===0?'b':'w'
    assert.equal(g.isAttacked(g.findPiece({color:their,type:'k'})[0],g.turn()),false,id)
  }
})
test('仕上げの一手はどの正解も受け付ける',()=>{
  const mate=get('chess','mate')
  const g=new Chess(mate.pos.fen)
  assert.deepEqual(g.moves().filter(m=>m.endsWith('#')),['Qg7#'])
  const gold=get('shogi','mate')
  assert.deepEqual(shogiDrops(gold.pos,'g').filter(to=>play(gold.pos,{to,drop:'g'}).outcome?.winner===0),[13])
  const close=get('go','finish')
  assert.equal(result('go','finish').go.captures[0],2)
  assert.ok(legal(close.pos).filter(to=>play(close.pos,{to}).go.captures[0]===2).every(to=>judge(close,{to}).ok))
})
test('意図しない終局や戦力不足が入らない',()=>{
  for(const kind of games)for(const l of courses[kind])for(const a of l.answers??[]){
    const {outcome}=play(l.pos,a)
    assert.equal(!!outcome,['win','mate','accept'].includes(l.id),kind+' '+l.id+' '+outcome?.reason)
  }
})
test('チェスの特別な手と勝敗が実際に成立する',()=>{
  const castle=result('chess','castle')
  assert.deepEqual(castle.cells.slice(60),['','wr','wk',''])
  const passant=result('chess','en-passant')
  assert.equal(passant.cells[27],'')
  assert.equal(passant.cells[19],'wp')
  const p=get('chess','promote')
  assert.equal(judge(p,{...p.answers[0],promotion:'n'}).ok,false)
  assert.equal(result('chess','promote').cells[p.answers[0].to],'wq')
  assert.equal(result('chess','mate').outcome.reason,'チェックメイト')
  assert.ok(new Chess(get('chess','stalemate').pos.fen).isStalemate())
  assert.ok(new Chess(get('chess','escape').pos.fen).inCheck())
  assert.equal(result('chess','escape').check,undefined)
})
test('将棋の持ち駒、成り、禁じ手、詰みを検証する',()=>{
  assert.equal(result('shogi','take').shogi.hands[0].p,1)
  assert.equal(result('shogi','drop').shogi.hands[0].p,0)
  for(const [id,mode] of [['promote','choice'],['forced','forced']]){
    const l=get('shogi',id),{from,to}=l.answers[0]
    assert.equal(shogiPromotion(l.pos,from,to),mode)
    assert.equal(result('shogi',id).cells[to],'bP')
  }
  for(const [id,piece] of [['two-pawns','p'],['immobile','n'],['pawn-mate','p']]){
    const {pos,focus}=get('shogi',id)
    assert.ok(pos.shogi.hands[0][piece])
    assert.ok(!pos.cells[focus[0]])
    assert.ok(!shogiDrops(pos,piece).includes(focus[0]))
  }
  assert.equal(result('shogi','mate').outcome.reason,'詰み')
})
test('囲碁で取れる形と打てない形、コウを区別する',()=>{
  for(const [id,reason] of [['suicide',/自分/],['ko',/コウ/]]){
    const {pos,focus}=get('go',id)
    assert.throws(()=>play(pos,{to:focus[0]}),reason)
  }
  assert.equal(result('go','capture').go.captures[0],1)
  assert.ok(result('go','exception').go.captures[0]>0)
})
test('囲碁の終局は各石・各点の同等な解答を受け付けて再開もできる',()=>{
  assert.equal(result('go','pass').go.passes,1)
  assert.ok(result('go','second-pass').go.review)
  for(const [id,field] of [['dead','dead'],['neutral','neutral']]){
    const lesson=get('go',id)
    assert.ok(lesson.answers.length>=2)
    for(const a of lesson.answers){
      const r=judge(lesson,a)
      assert.deepEqual(new Set(r.pos.go.review[field]),new Set(lesson.answers.map(a=>a.to)))
    }
  }
  const pos=result('go','accept'),{prisoners,territory,totals}=countGo(pos)
  assert.deepEqual(territory,[24,24])
  assert.deepEqual(totals,[26,30.5])
  assert.deepEqual(pos.outcome,{reason:'4目半勝ち',winner:1})
  assert.equal(prisoners[0],2)
  assert.equal(totals[0],territory[0]+2)
  assert.equal(totals[1],territory[1]+6.5)
  assert.ok(pos.outcome)
  const resume=result('go','resume')
  assert.equal(resume.go.review,undefined)
  assert.equal(resume.go.passes,0)
  assert.ok(legal(resume).length>0)
})

test('順不同でも最初の未完了に戻り、最後の未完了を解いたらまとめ。復習は最終問まで進む',()=>{
  const lessons=courses.gomoku,ids=lessons.map(l=>l.id)
  assert.equal(firstOpen(lessons,[]),0)
  assert.equal(firstOpen(lessons,[ids[0],ids[2]]),1)
  assert.equal(firstOpen(lessons,ids),-1)
  assert.equal(toSummary(lessons,ids.slice(1),0),true)
  assert.equal(toSummary(lessons,[],2),true)
  assert.equal(toSummary(lessons,ids,0),false)
  assert.equal(toSummary(lessons,[ids[0],ids[2]],0),false)
  assert.equal(toSummary(lessons,[ids[0]],1),false)
})
const progress='banbiyori-tutorial-v1-'
test('保存はゲーム別の小さな固定ID配列だけに限る',()=>{
  for(const kind of games){
    const key=progress+kind
    const ids=courses[kind].map(l=>l.id)
    const entry=value=>({key,value:JSON.stringify(value),revision:0})
    assert.ok(validEntry(entry(ids)))
    for(const v of [null,{},['a','a'],[''],['a'.repeat(41)],['a/b'],[0],['<svg>'],Array.from({length:101},(_,i)=>'a'+i)]){
      assert.equal(validProgress(v),false)
      assert.equal(validEntry(entry(v)),false)
    }
    assert.equal(validEntry({...entry(ids),key:key+'-extra'}),false)
  }
})
test('ゲストの壊れた値・未知のID・書き込み拒否と、ログインした本人の記録を分離する',t=>{
  const rows=new Map([[progress+'chess','{'],[progress+'go','["turn","retired"]'],['banbiyori-audio','off']])
  let deny=false
  const existing=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>rows.get(key)??null,
    setItem(key,value){if(deny)throw new Error('quota');rows.set(key,value)}
  }})
  t.after(()=>{if(existing)Object.defineProperty(globalThis,'localStorage',existing);else delete globalThis.localStorage})
  assert.deepEqual(readDone('chess'),[])
  assert.deepEqual(readDone('go'),['turn'])
  const updated=completeLesson('go',['turn'],'first')
  assert.deepEqual(updated,{before:['turn'],after:['turn','first'],saved:true})
  assert.deepEqual(new Set(JSON.parse(rows.get(progress+'go'))),new Set(['first','turn','retired']))
  assert.deepEqual(new Set(readDone('go')),new Set(['first','turn']))
  assert.deepEqual(readDone('shogi'),[])
  deny=true
  assert.equal(completeLesson('chess',[],'first').saved,false)
  assert.deepEqual(readDone('chess'),['first'])
  assert.equal(rows.get(progress+'chess'),'{')
  assert.equal(rows.get('banbiyori-audio'),'off')
  // A second guest tab can save while this one has only a temporary copy.
  assert.equal(completeLesson('shogi',[],'first').saved,false)
  rows.set(progress+'shogi','["take","future-id"]')
  deny=false
  const recovered=completeLesson('shogi',['first'],'pawn')
  assert.equal(recovered.saved,true)
  assert.deepEqual(new Set(recovered.after),new Set(['first','take','pawn']))
  assert.deepEqual(new Set(JSON.parse(rows.get(progress+'shogi'))),new Set(['first','take','future-id','pawn']))
  openBook({tag:'local-test',name:'学習者'},[{key:progress+'go',value:'["ko"]',revision:1}])
  assert.deepEqual(readDone('chess'),[])
  assert.deepEqual(readDone('go'),['ko'])
  activeBook().close()
  assert.equal(completeLesson('go',[],'ko').saved,false)
  assert.deepEqual(new Set(JSON.parse(rows.get(progress+'go'))),new Set(['first','turn','retired']))
})
