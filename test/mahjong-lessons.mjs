import test from 'node:test'
import assert from 'node:assert/strict'
import {waits} from '../lib/mahjong/actions.ts'
import {lessons} from '../lib/mahjong/lessons.ts'
import {storageKey} from '../lib/mahjong/storage.ts'
import {validEntry} from '../lib/player/records.ts'
import {validTile,normal} from '../lib/mahjong/tiles.ts'
import {readDone,completeLesson,temporaryDone} from '../lib/tutorial/storage.ts'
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
test('終えた問題だけ保存し、順不同でも最初の未完了へ戻れる。旧進捗と本人キーは別',()=>{
  const all=new Map(),key=storageKey('lessons')
  globalThis.localStorage={getItem:k=>all.get(k)??null,setItem:(k,v)=>all.set(k,v)}
  all.set(key,'["future"]')
  assert.deepEqual(readDone('mahjong'),[])
  const second=completeLesson('mahjong',[],lessons[1].id)
  assert.equal(second.saved,true)
  assert.equal(firstOpen(lessons,second.after),0)
  const first=completeLesson('mahjong',second.after,lessons[0].id)
  assert.equal(firstOpen(lessons,readDone('mahjong')),2)
  assert.ok(all.get(key).includes('future'))
  assert.equal(completeLesson('mahjong',first.after,lessons[0].id).after.length,2)
  assert.ok(validEntry({key,value:all.get(key),revision:0}))
  assert.ok(!validEntry({key,value:'[null]',revision:1}))
  all.set(key,'[null]')
  assert.deepEqual(readDone('mahjong'),[])
  localStorage.setItem=()=>{throw Error('quota')}
  const result=completeLesson('mahjong',[],lessons[0].id)
  assert.equal(result.saved,false)
  assert.equal(temporaryDone('mahjong'),true)
  assert.equal(result.after.length,1)
  assert.equal(firstOpen(lessons,lessons.map(l=>l.id)),-1)
  // A second tab succeeds while the first tab still has its first answer in memory.
  all.set(key,JSON.stringify([lessons[1].id]))
  localStorage.setItem=(k,v)=>all.set(k,v)
  const recovered=completeLesson('mahjong',result.after,lessons[2].id)
  assert.equal(recovered.saved,true)
  assert.equal(temporaryDone('mahjong'),false)
  assert.deepEqual(new Set(JSON.parse(all.get(key))),new Set(lessons.slice(0,3).map(l=>l.id)))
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
