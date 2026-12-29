import assert from 'node:assert/strict'
import test from 'node:test'
import {recording} from './hockey-film-fixture.mjs'
import {filmPrefix,parseFilm} from '../lib/hockey/archive.ts'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {hockeySaved,saveHockey,readHockey,onlineHockeyResult,hockeySummary,hockeyPrefix} from '../lib/hockey/records.ts'

const win={id:'a'.repeat(32),level:'easy',at:100,blue:5,red:0}
const loss={...win,id:'b'.repeat(32),level:'hard',at:200,blue:4,red:5}
const entry=r=>({key:'banbiyori-hockey-v1-'+r.id,value:JSON.stringify(r),revision:0})

test('完了したCPU戦を新規作成でき、無効なレベルや点数を拒否する',()=>{
  assert.ok(validEntry(entry(win)))
  assert.ok(validEntry(entry(loss)))
  const e=entry(win)
  for(const bad of [{blue:3},{red:5},{red:-1},{red:1.5},{red:'2'},{blue:6},{mode:'lesson'},
    {id:'X'.repeat(32)},{id:1212},{id:'x'},{level:'duo'},{level:'lesson'},{at:-1},{at:8640000000000001}]){
    assert.equal(validEntry(entry({...win,...bad})),false,JSON.stringify(bad))
  }
  for(const bad of [{key:entry(loss).key},{value:null},{value:'{'},{value:'null'},{revision:1}]){
    assert.equal(validEntry({...e,...bad}),false)
  }
})

const end={finished:{id:'9'.repeat(32),at:2000},seat:1,rink:{score:[2,5]},game:{outcome:{winner:1}}}
test('ゲストで記録せず、ログイン後は同一IDを二重に保存しない',()=>{
  const final=onlineHockeyResult(end)
  assert.equal(saveHockey(final),false)
  assert.equal(saveHockey(win),false)
  assert.deepEqual(readHockey(),[])
  const duplicate={...entry(loss),key:hockeyPrefix+'c'.repeat(32)}
  openBook({tag:'0000000001',name:'テスト'},[duplicate,{...entry(loss),revision:1},
    {key:hockeyPrefix+'d'.repeat(32),value:'{}',revision:1}])
  const book=activeBook()
  try{
    assert.deepEqual(readHockey(),[loss])
    assert.equal(saveHockey({...win,blue:4}),false)
    assert.equal(saveHockey(win),true)
    assert.equal(saveHockey(win),true)
    assert.equal(saveHockey({...win,red:3}),false)
    assert.deepEqual(readHockey(),[loss,win])
    assert.equal(book.read(entry(loss).key),entry(loss).value)
    assert.deepEqual(hockeySaved(win.id),{score:true,film:false})
    assert.equal(saveHockey(win,'_'.repeat(200001)),true)
    assert.deepEqual(hockeySaved(win.id),{score:true,film:false})
    const data=recording({points:[0,0,1,1,1,1,1]}).data
    assert.ok(saveHockey(final,data,1))
    assert.ok(saveHockey(final,data,1))
    assert.deepEqual(hockeySaved(final.id),{score:true,film:true})
    const raw=book.read(filmPrefix+final.id)
    assert.equal(JSON.parse(raw).side,1)
    assert.ok(parseFilm(raw,final))
    assert.equal(parseFilm(raw,{...final,at:final.at+1}),null)
    assert.equal(parseFilm(raw,{...final,level:'normal'}),null)
    assert.equal(parseFilm(raw,{...final,red:1}),null)
    assert.equal(parseFilm(raw,{...final,id:win.id}),null)
    assert.deepEqual(readHockey('online'),[final])
    assert.deepEqual(readHockey('cpu'),[loss,win])
    assert.equal(hockeySummary(readHockey('cpu')).wins,1)
    assert.deepEqual(readHockey('practice'),[])
  }finally{book.close()}
  assert.equal(saveHockey(win),false)
  assert.deepEqual(readHockey(),[])
})

test('得点を足さず試合ごとに勝率を集計する',()=>{
  const rows=[loss,win,{...loss,id:'f'.repeat(32),level:'easy'}]
  assert.deepEqual(hockeySummary(rows),{played:3,wins:1,losses:2,draws:0,rate:1/3})
  assert.deepEqual(hockeySummary(rows,'easy'),{played:2,wins:1,losses:1,draws:0,rate:.5})
  assert.equal(hockeySummary(rows,'hard').rate,0)
  assert.equal(hockeySummary(rows,'normal').rate,null)
})

test('赤側の本人から見た点数を集計し、途中終了は保存しない',()=>{
  const final=onlineHockeyResult(end)
  assert.deepEqual(final,{...end.finished,level:'online',blue:5,red:2})
  assert.equal(onlineHockeyResult({...end,finished:undefined}),undefined)
  assert.equal(onlineHockeyResult({...end,game:{outcome:{winner:null}}}),undefined)
  assert.ok(validEntry(entry(final)))
})

test('会員の台の再開情報には台IDが必須で、ゲストのチケットは拒否する',()=>{
  const valid=data=>validEntry({key:'banbiyori-seat-v1',value:JSON.stringify(data),revision:1})
  const saved={game:{kind:'hockey'},code:'123456',expires:2000,table:'a'.repeat(32)}
  assert.ok(valid(saved))
  assert.equal(valid({...saved,table:undefined}),false)
  assert.equal(valid({...saved,token:'a'.repeat(48)}),false)
  assert.equal(valid({...saved,score:[3,2]}),false)
})

test('replay records require matching keys, perspective, metadata, scores and a complete trace',()=>{
  const key=filmPrefix+win.id,data=recording({points:[0,0,0,0,0]}).data
  const pack={v:1,result:win,side:0,data}
  const e={key,value:JSON.stringify(pack),revision:0}
  assert.ok(validEntry(e))
  assert.ok(parseFilm(e.value))
  for(const bad of [{v:2},{side:1},{side:'0'},{data:null},{data:data.slice(15)},{result:{...win,red:1}},
    {result:{...win,level:'lesson'}},{result:{...win,name:'x'}},{token:'private'},{result:null}]){
    const value=JSON.stringify({...pack,...bad})
    assert.equal(validEntry({...e,value}),false)
    assert.equal(parseFilm(value),null)
  }
  for(const bad of [{revision:1},{key:filmPrefix+loss.id},{value:'@'},{value:null},{value:' '.repeat(200000)+e.value}]){
    assert.equal(validEntry({...e,...bad}),false)
  }
})
