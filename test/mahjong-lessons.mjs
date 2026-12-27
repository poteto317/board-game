import test from 'node:test'
import assert from 'node:assert/strict'
import {waits} from '../lib/mahjong/actions.ts'
import {lessons} from '../lib/mahjong/lessons.ts'
import {storageKey} from '../lib/mahjong/storage.ts'
import {validEntry} from '../lib/player/records.ts'
import {validTile,normal} from '../lib/mahjong/tiles.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {readDone,completeLesson} from '../lib/tutorial/storage.ts'
import {firstOpen,validProgress} from '../lib/tutorial/progress.ts'

test('麻雀を牌の種類、進行、役、守り、得点まで段階的に学ぶ。正答は一つで全問に理由がある',()=>{
  assert.ok(lessons.length>=25)
  assert.ok(validProgress(lessons.map(l=>l.id)))
  const all=lessons.map(l=>l.title+' '+l.text).join('/')
  for(const term of ['萬子','筒子','索子','字牌','順子','刻子','雀頭','役牌','タンヤオ','ピンフ','赤','七対子','テンパイ','カン','ロン','チー','ポン','リーチ','フリテン','現物','流局','ドラ','親','点'])
    assert.ok(all.includes(term),term)
  for(const l of lessons){
    assert.ok(l.chapter&&l.title&&l.prompt&&l.text.length>16&&l.why.length>9,l.id)
    assert.ok(l.answers.length>=2&&l.answers.length<=4)
    assert.ok(l.correct>=0&&l.correct<l.answers.length)
    assert.equal(new Set(l.answers.map(a=>JSON.stringify(a))).size,l.answers.length)
    assert.ok(l.answers.some(a=>a.faces.length)||l.groups.length,l.id)
    for(const g of [...l.groups,...l.answers.map(a=>a.faces)]){
      assert.ok(g.every(validTile),l.id)
      for(const f of g)assert.ok(g.filter(t=>normal(t)===normal(f)).length<=4,l.id)
    }
  }
})
test('麻雀の教材もゲストは表示中だけ進め、本人の教材は未知IDも保持する',t=>{
  const key=storageKey('lessons')
  const before=JSON.stringify([lessons[2].id,'future'])
  globalThis.localStorage={getItem:()=>before}
  t.after(()=>{delete globalThis.localStorage})
  assert.deepEqual(readDone('mahjong'),[])
  const second=completeLesson('mahjong',[],lessons[1].id)
  assert.equal(second.saved,true)
  assert.equal(firstOpen(lessons,second.after),0)
  const first=completeLesson('mahjong',second.after,lessons[0].id)
  assert.equal(firstOpen(lessons,first.after),2)
  assert.equal(completeLesson('mahjong',first.after,lessons[0].id).after.length,2)
  assert.deepEqual(readDone('mahjong'),[])
  assert.ok(validEntry({key,value:before,revision:0}))
  assert.ok(!validEntry({key,value:'[null]',revision:1}))
  assert.equal(firstOpen(lessons,lessons.map(l=>l.id)),-1)
  openBook({tag:'0123456789',name:'学習者'},[{key,value:before,revision:1}])
  const book=activeBook()
  t.mock.method(book,'flush',async()=>{})
  assert.deepEqual(readDone('mahjong'),[lessons[2].id])
  assert.ok(completeLesson('mahjong',[],lessons[0].id).saved)
  assert.deepEqual(JSON.parse(book.read(key)),[lessons[2].id,'future',lessons[0].id])
  book.close()
})

test('完成形の教材と打牌の練習は、対局と同じ判定で説明どおりの牌だけを待つ',()=>{
  const examples={
    complete:['z5'],'seven-pairs':['z7'],orphans:['z7'],ready:['s4','s7'],
    tsumo:['z7'],closed:['p7'],ron:['p5','p8'],discard:['p2','p5'],declare:['s3','s6']
  }
  for(const [id,expected] of Object.entries(examples)){
    const l=lessons.find(l=>l.id===id)
    const tiles=l.groups.flat()
    if(tiles.length===14){
      const cut=tiles.indexOf(l.answers[l.correct].faces[0])
      assert.ok(cut>=0,id)
      tiles.splice(cut,1)
    }
    assert.equal(tiles.length,13,id)
    assert.deepEqual(waits({tiles,melds:[]}),expected,id)
  }
})
