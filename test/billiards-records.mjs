import test from 'node:test'
import assert from 'node:assert/strict'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {clearGuestSeats,loadRoom,rememberRoom,keepTableSeat} from '../lib/roomResume.ts'
import {readBilliards,resultFor,saveBilliards,billiardsSaveStatus,billiardsSummary} from '../lib/billiards/records.ts'
import {billiardsPrefix,isBilliardsResult} from '../lib/billiards/result.ts'
import {rack} from '../lib/billiards/game.ts'

const win={id:'a'.repeat(32),at:200,level:'normal',potted:7,rival:2,result:'win'}
const loss={...win,id:'b'.repeat(32),at:300,level:'hard',potted:0,rival:0,result:'loss'}
const entry=r=>({key:billiardsPrefix+r.id,value:JSON.stringify(r),revision:0})
const board=rack(2,0,()=>.5)
board.groups=['solid','stripe']
board.balls[1]=null
board.balls[9]=board.balls[10]=null
const room={bl:1,code:'123456',table:'e'.repeat(32),token:'f'.repeat(48),round:1,seat:1,paired:true,
  game:{kind:'billiards',outcome:null},board,votes:[],expires:Date.now()+50000}
const end={...room,game:{kind:'billiards',outcome:{winner:0,reason:'投了'}},finished:{id:'d'.repeat(32),at:600}}
const row=resultFor(board,1,'online',end.finished,end.game.outcome)

test('a score keeps only the group balls potted and the winner',()=>{
  assert.deepEqual(row,{...end.finished,level:'online',potted:2,rival:1,result:'loss'})
  assert.equal(resultFor(rack(2),0,'easy',end.finished,{winner:0}).potted,0)
  for(const r of [win,loss,row])assert.ok(validEntry(entry(r)))
  assert.ok(guestRecordKey(entry(win).key))
  assert.ok(!validEntry({...entry(win),revision:1}))
  assert.ok(!validEntry({...entry(win),key:entry(loss).key}))
  for(const invalid of [{at:0},{level:'shared'},{id:'x'},{potted:8},{rival:-1},{result:'draw'},{token:'x'}]){
    assert.ok(!isBilliardsResult({...win,...invalid}))
    assert.ok(!validEntry(entry({...win,...invalid})))
  }
})
test('guests keep a seat for a rematch vote but never save scores',()=>{
  clearGuestSeats()
  assert.ok(!saveBilliards(win))
  assert.ok(rememberRoom(room))
  assert.equal(loadRoom().resume.token,room.token)
  assert.ok(rememberRoom(end))
  assert.equal(loadRoom().resume,null)
  assert.ok(keepTableSeat(end))
  assert.ok(rememberRoom({...end,votes:[1]}))
  assert.equal(loadRoom().resume.token,room.token)
  assert.deepEqual(readBilliards(),[])
  clearGuestSeats()
})
test('members save once, keep an unsent score and release the seat afterwards',async t=>{
  let online=false
  t.mock.method(globalThis,'fetch',async(_url,opts)=>{
    if(!online)throw new Error('offline')
    return Response.json({saved:JSON.parse(opts.body).entries.map(()=>true)})
  })
  openBook({tag:'A000000001',name:'テスト'},[entry(win)])
  const book=activeBook()
  try{
    assert.ok(saveBilliards(loss)&&saveBilliards(loss))
    assert.equal(saveBilliards({...loss,rival:3}),false)
    assert.deepEqual(readBilliards('cpu'),[loss,win])
    assert.deepEqual(billiardsSummary(readBilliards()),{played:2,wins:1,losses:1,draws:0,rate:.5})
    assert.ok(rememberRoom(end))
    await book.flush()
    assert.notEqual(billiardsSaveStatus(row),'saved')
    // The room may expire or a new round start; the unsent score stays.
    assert.ok(rememberRoom({...room,round:2}))
    assert.deepEqual(readBilliards('online'),[row])
    online=true
    await book.flush()
    assert.equal(billiardsSaveStatus(row),'saved')
  }finally{book.close()}
})
