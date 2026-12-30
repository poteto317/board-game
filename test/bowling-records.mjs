import test from 'node:test'
import assert from 'node:assert/strict'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {clearGuestSeats,loadRoom,rememberRoom,keepTableSeat} from '../lib/roomResume.ts'
import {readBowling,resultFor,saveBowling,bowlingSaveStatus,bowlingSummary} from '../lib/bowling/records.ts'
import {bowlingPrefix,isBowlingResult} from '../lib/bowling/result.ts'
import {start} from '../lib/bowling/game.ts'

const win={id:'a'.repeat(32),at:200,level:'normal',score:150,rival:90,result:'win',resigned:false}
const loss={...win,id:'b'.repeat(32),at:300,level:'hard',score:80,rival:200,result:'loss'}
const draw={...win,id:'c'.repeat(32),at:400,score:100,rival:100,result:'draw'}
const entry=r=>({key:bowlingPrefix+r.id,value:JSON.stringify(r),revision:0})
const board={...start(2),rolls:[[10,3,4],[5,5,2]]}
const room={bw:1,code:'123456',table:'e'.repeat(32),token:'f'.repeat(48),round:1,seat:1,paired:true,
  game:{kind:'bowling',outcome:null},board,votes:[],expires:Date.now()+50000}
const end={...room,game:{kind:'bowling',outcome:{winner:0,reason:'投了'}},finished:{id:'d'.repeat(32),at:600}}
const row=resultFor(board,1,'online',end.finished,end.game.outcome)

test('scores stay between 0 and 300 and match the result unless someone resigned',()=>{
  assert.deepEqual(row,{...end.finished,level:'online',score:14,rival:24,result:'loss',resigned:true})
  assert.equal(resultFor(board,0,'easy',end.finished).result,'win')
  for(const r of [win,loss,draw,row,{...row,result:'win'}])assert.ok(validEntry(entry(r)),JSON.stringify(r))
  assert.ok(guestRecordKey(entry(win).key))
  assert.ok(!validEntry({...entry(win),revision:1}))
  assert.ok(!validEntry({...entry(win),key:entry(loss).key}))
  for(const invalid of [{at:0},{level:'shared'},{id:'x'},{score:301},{rival:-1},{score:1.5},{result:'loss'},
    {resigned:true},{resigned:'no'},{token:'x'}]){
    assert.ok(!isBowlingResult({...win,...invalid}),JSON.stringify(invalid))
  }
  assert.ok(!isBowlingResult({...row,result:'draw'}))
})
test('guests keep a seat for a rematch vote but never save scores',()=>{
  clearGuestSeats()
  assert.ok(!saveBowling(win))
  assert.ok(rememberRoom(room))
  assert.equal(loadRoom().resume.token,room.token)
  assert.ok(rememberRoom(end))
  assert.equal(loadRoom().resume,null)
  assert.ok(keepTableSeat(end))
  assert.ok(rememberRoom({...end,votes:[1]}))
  assert.equal(loadRoom().resume.token,room.token)
  assert.deepEqual(readBowling(),[])
  clearGuestSeats()
})
test('members save once and keep an unsent score through a new round',async t=>{
  let online=false
  t.mock.method(globalThis,'fetch',async(_url,opts)=>{
    if(!online)throw new Error('offline')
    return Response.json({saved:JSON.parse(opts.body).entries.map(()=>true)})
  })
  openBook({tag:'A000000001',name:'テスト'},[entry(win)])
  const book=activeBook()
  try{
    assert.ok(saveBowling(loss)&&saveBowling(loss)&&saveBowling(draw))
    assert.equal(saveBowling({...loss,rival:201}),false)
    assert.deepEqual(readBowling('cpu'),[draw,loss,win])
    assert.deepEqual(bowlingSummary(readBowling()),{played:3,wins:1,losses:1,draws:1,rate:.5})
    assert.ok(rememberRoom(end))
    await book.flush()
    assert.notEqual(bowlingSaveStatus(row),'saved')
    assert.ok(rememberRoom({...room,round:2}))
    assert.deepEqual(readBowling('online'),[row])
    online=true
    await book.flush()
    assert.equal(bowlingSaveStatus(row),'saved')
  }finally{book.close()}
})
