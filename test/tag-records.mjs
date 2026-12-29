import assert from 'node:assert/strict'
import test from 'node:test'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {loadRoom,rememberRoom,clearGuestSeats} from '../lib/roomResume.ts'
import {createMatch} from '../lib/tag/match.ts'
import {readTag,saveTag,tagSummary,tagPrefix,resultFor} from '../lib/tag/records.ts'

const win={id:'e'.repeat(32),at:200,actor:'wolf',course:'woods',tags:4,won:true,players:3,level:'easy',seconds:60}
const loss={...win,id:'f'.repeat(32),at:400,level:'hard',won:false}
const online={...win,id:'c'.repeat(32),at:600,level:'online'}
const entry=r=>({key:tagPrefix+r.id,value:JSON.stringify(r),revision:0})
const room={code:'345678',tg:1,table:'d'.repeat(32),game:{kind:'tag'},token:'a'.repeat(48),expires:Date.now()+60000}
test('検証済みの結果のみ新規保存し、ゲストの旧キーも対象にする',()=>{
  assert.ok(validEntry(entry(win)))
  assert.ok(guestRecordKey(entry(win).key))
  for(const data of [{actor:'cat'},{id:4},{at:-1},{id:'wrong'},{level:'duo'},{won:1},{seconds:31},
    {players:5},{players:1},{players:2.5},{tags:99},{tags:-1},{tags:'1'},{course:'constructor'},{token:'bad'}]){
    assert.equal(validEntry(entry({...win,...data})),false)
  }
  assert.equal(validEntry({...entry(win),key:entry(loss).key}),false)
  assert.equal(validEntry({...entry(win),revision:1}),false)
})
test('最終刻みで鬼だった本人だけが負け、途中終了は結果なし',()=>{
  const m=createMatch({course:'woods',seconds:60},['rabbit','wolf','tanuki'],2)
  const end={id:win.id,at:win.at}
  m.runners[1].tags=4
  assert.equal(resultFor(m,1,'easy',end),undefined)
  m.tick=m.limit
  assert.deepEqual(resultFor(m,1,'easy',end),win)
  assert.equal(resultFor(m,2,'online',end).won,false)
  assert.equal(resultFor(m,3,'normal',end),undefined)
})

test('同じページ内だけゲストが復帰でき、ゲストの結果を一切保存しない',()=>{
  assert.equal(saveTag(win),false)
  assert.deepEqual(readTag(),[])
  rememberRoom(room)
  assert.equal(loadRoom().resume.token,room.token)
  clearGuestSeats()
  assert.equal(loadRoom().resume,null)
  rememberRoom(room)
  rememberRoom({...room,game:{kind:'tag',outcome:{reason:'終了'}}})
  assert.equal(loadRoom().resume,null)
})

test('本人の1件だけを反映し、強さ別とオンラインを分け、終了した席を消す',()=>{
  openBook({tag:'A000000001',name:'テスト'},[entry(loss),{...entry(loss),key:entry(online).key}])
  const b=activeBook()
  try{
    assert.deepEqual(readTag(),[loss])
    assert.ok(saveTag(win))
    assert.ok(saveTag(win))
    assert.equal(saveTag({...win,tags:3}),false)
    assert.deepEqual(readTag('cpu'),[loss,win])
    assert.equal(tagSummary(readTag(),'easy').rate,1)
    assert.equal(tagSummary(readTag(),'hard').rate,0)
    assert.equal(tagSummary(readTag(),'normal').rate,null)
    assert.equal(tagSummary(readTag('cpu')).rate,0.5)
    assert.equal(saveTag(online),false)
    const row={...online,id:'b'.repeat(32)}
    assert.ok(saveTag(row))
    assert.deepEqual(readTag('online'),[row])
    assert.equal(rememberRoom(room),true)
    const {resume}=loadRoom()
    assert.equal(resume.table,room.table)
    assert.equal(resume.token,undefined)
    const saved={key:'banbiyori-seat-v1',value:JSON.stringify(resume),revision:0}
    assert.ok(validEntry(saved))
    assert.equal(validEntry({...saved,value:JSON.stringify({...resume,token:room.token})}),false)
    rememberRoom({...room,game:{kind:'tag',outcome:{reason:'終了'}}})
    assert.equal(loadRoom().resume,null)
  }finally{b.close()}
})
