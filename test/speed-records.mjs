import assert from 'node:assert/strict'
import test from 'node:test'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {clearGuestSeats,loadRoom,rememberRoom,updateSpeedSeat,refreshSpeedSeat,keepSpeedSeat,speedVotePending,seatKey} from '../lib/roomResume.ts'
import {readSpeed,resultFor,saveSpeed,speedSummary,speedSaveStatus} from '../lib/speed/records.ts'
import {speedPrefix,isSpeedResult} from '../lib/speed/result.ts'
import {position} from './speed-fixture.mjs'

const win={id:'a'.repeat(32),at:200,level:'normal',left:0,rival:6,result:'win'}
const loss={...win,id:'b'.repeat(32),at:300,level:'hard',left:2,rival:0,result:'loss'}
const draw={...win,id:'c'.repeat(32),at:400,rival:0,result:'draw'}
const entry=r=>({key:speedPrefix+r.id,value:JSON.stringify(r),revision:0})
const room={sp:1,code:'123456',table:'e'.repeat(32),token:'f'.repeat(48),round:1,seat:1,paired:true,
  game:{kind:'speed',outcome:null},status:'playing',votes:[],expires:Date.now()+50000}
const end={...room,game:{kind:'speed',outcome:{winner:0}},status:'over',finished:{id:'d'.repeat(32),at:600},
  board:{...position([],[0,4]),winner:0}}
const row=resultFor(end.board,1,'online',end.finished)
const profile={tag:'A000000001',name:'テスト'}

test('成績はいつ、どの強さ、何枚残りかだけ。札と相手の識別情報や不整合は残さない',()=>{
  assert.deepEqual(row,{...end.finished,level:'online',left:2,rival:0,result:'loss'})
  assert.ok(validEntry(entry(row)))
  assert.ok(validEntry(entry(draw)))
  assert.ok(guestRecordKey(entry(win).key))
  assert.ok(!validEntry({...entry(win),revision:1}))
  assert.ok(!validEntry({...entry(win),key:entry(loss).key}))
  for(const invalid of [{at:NaN},{at:0},{at:1e20},{level:'shared'},{level:'guest'},{id:'x'},{left:-1},
    {rival:26},{rival:0},{left:1},{rival:5.5},{result:'loss'},{token:'x'},{hands:[]}]){
    assert.ok(!isSpeedResult({...win,...invalid}))
    assert.ok(!validEntry(entry({...win,...invalid})))
  }
  assert.ok(isSpeedResult({...row,left:25,rival:25}))
})

test('ゲストは対戦中と再戦待ちの席だけをページ内に保持する',()=>{
  assert.equal(saveSpeed(row),false)
  assert.deepEqual(readSpeed(),[])
  assert.ok(rememberRoom(room))
  assert.equal(loadRoom().resume.token,room.token)
  assert.ok(rememberRoom(end))
  assert.equal(loadRoom().resume,null)
  assert.ok(keepSpeedSeat(end))
  const vote={...end,votes:[1]}
  assert.equal(speedVotePending(vote),true)
  assert.ok(rememberRoom(vote))
  assert.equal(loadRoom().resume.table,room.table)
  clearGuestSeats()
  assert.equal(loadRoom().resume,null)
})

test('会員の成績を一度だけ保存し強さ・引き分けを分ける。保存失敗や再戦の際は復帰席を維持する',async t=>{
  const clash={...row,id:'9'.repeat(32)}
  openBook(profile,[entry(win),{...entry(loss),key:entry(clash).key}])
  const book=activeBook()
  try{
    assert.deepEqual(readSpeed(),[win])
    assert.equal(saveSpeed(clash),false)
    assert.ok(saveSpeed(loss)&&saveSpeed(loss)&&saveSpeed(draw))
    assert.equal(saveSpeed({...loss,left:3}),false)
    assert.deepEqual(readSpeed('cpu'),[draw,loss,win])
    assert.deepEqual(speedSummary(readSpeed()),{played:3,wins:1,losses:1,draws:1,rate:0.5})
    assert.equal(speedSummary(readSpeed(),'normal').rate,1)
    assert.equal(speedSummary(readSpeed(),'easy').rate,null)
    assert.equal(speedSummary(readSpeed(),'hard').rate,0)
    assert.ok(rememberRoom(room))
    const {resume}=loadRoom()
    assert.ok(!resume.token)
    assert.ok(validEntry({key:seatKey,revision:0,value:JSON.stringify(resume)}))
    assert.ok(!validEntry({key:seatKey,revision:0,value:JSON.stringify({...resume,token:room.token})}))
    const blocked=t.mock.method(book,'write',()=>false)
    assert.equal(rememberRoom(end),false)
    assert.equal(loadRoom().resume.table,room.table)
    blocked.mock.restore()
    t.mock.method(globalThis,'fetch',async(_url,opts)=>Response.json({saved:JSON.parse(opts.body).entries.map(()=>true)}))
    assert.ok(updateSpeedSeat(room,end))
    assert.equal(speedSaveStatus(row),'saving')
    await book.flush()
    assert.equal(speedSaveStatus(row),'saved')
    assert.ok(rememberRoom(end))
    assert.equal(loadRoom().resume,null)
    assert.deepEqual(readSpeed('online'),[row])
    assert.ok(keepSpeedSeat(end))
    assert.ok(rememberRoom({...end,votes:[1]}))
    assert.equal(loadRoom().resume.table,room.table)
    await t.test('試合中の復帰期限はまとめて保存し、離席時に同じ卓だけ延長する',t=>{
      const writes=t.mock.method(book,'write')
      assert.ok(rememberRoom(room))
      let prev=room
      for(let i=1;i<=60;i++){
        const next={...room,expires:room.expires+1000*i}
        assert.ok(updateSpeedSeat(prev,next))
        assert.equal(writes.mock.callCount(),i===60?2:1)
        prev=next
      }
      const leaving={...prev,expires:prev.expires+2000}
      refreshSpeedSeat(leaving)
      assert.equal(loadRoom().resume.expires,leaving.expires)
      refreshSpeedSeat(prev)
      refreshSpeedSeat({...leaving,table:'c'.repeat(32),expires:prev.expires+3000})
      assert.equal(writes.mock.callCount(),3)
      const retry={...leaving,round:2,expires:leaving.expires+1}
      writes.mock.mockImplementationOnce(()=>false)
      assert.equal(updateSpeedSeat(end,retry),false)
      assert.ok(updateSpeedSeat(end,retry))
      assert.equal(loadRoom().resume.expires,retry.expires)
      book.write(seatKey,null)
      refreshSpeedSeat({...retry,expires:retry.expires+2000})
      assert.equal(loadRoom().resume,null)
    })
  }finally{book.close()}
  assert.deepEqual(readSpeed(),[])
  assert.throws(()=>openBook({...profile,tag:'B000000001'},[]),/owner/)
})
