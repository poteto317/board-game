import assert from 'node:assert/strict'
import test from 'node:test'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {saveHockey,readHockey,hockeySummary,hockeyPrefix} from '../lib/hockey/records.ts'

const win={id:'a'.repeat(32),level:'easy',at:100,blue:5,red:0}
const loss={...win,id:'b'.repeat(32),level:'hard',at:200,blue:4,red:5}
const entry=r=>({key:'banbiyori-hockey-v1-'+r.id,value:JSON.stringify(r),revision:0})

test('本人の完了したCPU戦だけを新規作成できる',()=>{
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

test('ゲストで記録せず、ログイン後は同一IDを二重に保存しない',()=>{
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
