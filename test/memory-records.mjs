import test from 'node:test'
import assert from 'node:assert/strict'
import {validEntry} from '../lib/player/records.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {guestRecordKey} from '../lib/player/guestCleanup.ts'
import {clearGuestSeats,loadRoom,rememberRoom,keepMemorySeat,seatKey,watchSeatRemoval} from '../lib/roomResume.ts'
import {readMemory,resultFor,saveMemory,memorySaveStatus,memorySummary} from '../lib/memory/records.ts'
import {memoryPrefix,isMemoryResult} from '../lib/memory/result.ts'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'

const win={id:'a'.repeat(32),at:200,level:'normal',size:12,pairs:5,rival:1,result:'win'}
const loss={...win,id:'b'.repeat(32),at:300,level:'hard',size:52,pairs:2,rival:24,result:'loss'}
const draw={...win,id:'c'.repeat(32),at:400,pairs:3,rival:3,result:'draw'}
const entry=r=>({key:memoryPrefix+r.id,value:JSON.stringify(r),revision:0})
const room={mm:1,code:'123456',table:'e'.repeat(32),token:'f'.repeat(48),round:1,seat:1,paired:true,
  game:{kind:'memory',outcome:null},votes:[],expires:Date.now()+50000}
const end={...room,game:{kind:'memory',outcome:{winner:0,reason:'投了'}},finished:{id:'d'.repeat(32),at:600},
  board:{scores:[2,4],cards:Array(24).fill(null)}}
const row=resultFor(end.board,1,'online',end.finished,end.game.outcome)

test('results contain only scores and level, and distinguish resignations from completed rounds',()=>{
  assert.deepEqual(row,{...end.finished,level:'online',size:24,pairs:4,rival:2,result:'loss'})
  assert.deepEqual(resultFor({scores:[3,3],cards:Array(12)},0,'normal',draw),draw)
  for(const r of [win,loss,draw,row])assert.ok(validEntry(entry(r)))
  assert.ok(guestRecordKey(entry(win).key))
  assert.ok(!validEntry({...entry(win),revision:1}))
  assert.ok(!validEntry({...entry(win),key:entry(loss).key}))
  for(const invalid of [{at:NaN},{at:0},{at:1e20},{size:16},{size:24},{level:'online'},{level:'shared'},{id:'x'},
    {rival:-1},{pairs:4.5},{pairs:6},{result:'loss'},{token:'x'},{cards:[]},{rival:5}]){
    assert.ok(!isMemoryResult({...win,...invalid}))
    assert.ok(!validEntry(entry({...win,...invalid})))
  }
  assert.ok(!isMemoryResult({...row,result:'draw'}))
  assert.ok(!isMemoryResult({...row,rival:9}))
  assert.ok(!isMemoryResult({...row,rival:8,result:'win'}))
})

test('the save API rejects an array containing valid score JSON before binding it to SQLite',async t=>{
  const db=storage()
  t.after(()=>db.close())
  const user={userId:'memory-records',email:'records@example.invalid'}
  const {tag}=await actorFor(user)
  const origin='https://board.example'
  const post=body=>playerApi(new Request(origin+'/api/player',{method:'POST',
    headers:{origin,'content-type':'application/json',[profileHeader]:tag},body:JSON.stringify(body)}),db,user)
  assert.equal((await post({op:'start',name:'テスト'})).status,200)
  const score=entry(win)
  assert.equal((await post({op:'save',entries:[{...score,value:[score.value]}]})).status,400)
  assert.equal((await post({op:'save',entries:[score]})).status,200)
})

test('guests can return to live games and votes but never save scores',()=>{
  clearGuestSeats()
  assert.ok(!saveMemory(win))
  assert.ok(rememberRoom(room))
  assert.equal(loadRoom().resume.token,room.token)
  assert.ok(rememberRoom(end))
  assert.equal(loadRoom().resume,null)
  assert.ok(keepMemorySeat(end))
  assert.equal(loadRoom().resume.table,room.table)
  assert.ok(rememberRoom({...end,votes:[1]}))
  assert.equal(loadRoom().resume.token,room.token)
  assert.deepEqual(readMemory(),[])
  clearGuestSeats()
})

test('signed seats omit credentials and retries cannot duplicate or overwrite scores',async t=>{
  t.mock.method(globalThis,'fetch',async(_url,opts)=>Response.json({saved:JSON.parse(opts.body).entries.map(()=>true)}))
  openBook({tag:'A000000001',name:'テスト'},[entry(win)])
  const book=activeBook()
  try{
    assert.ok(saveMemory(loss)&&saveMemory(loss)&&saveMemory(draw))
    assert.equal(memorySaveStatus(win),'saved')
    assert.equal(memorySaveStatus(loss),'saving')
    assert.equal(memorySaveStatus({...win,pairs:4,rival:2}),'conflict')
    assert.equal(memorySaveStatus(row),'missing')
    assert.equal(saveMemory({...loss,pairs:3,rival:23}),false)
    assert.deepEqual(readMemory('cpu'),[draw,loss,win])
    assert.deepEqual(memorySummary(readMemory()),{played:3,wins:1,losses:1,draws:1,rate:0.5})
    assert.equal(memorySummary(readMemory(),'normal').rate,1)
    assert.equal(memorySummary(readMemory(),'easy').rate,null)
    assert.equal(memorySummary(readMemory(),'hard').rate,0)
    assert.ok(rememberRoom(room))
    await book.flush()
    assert.equal(memorySaveStatus(loss),'saved')
    const {resume}=loadRoom()
    assert.ok(!resume.token)
    const valid=data=>validEntry({key:seatKey,revision:0,value:JSON.stringify(data)})
    assert.ok(valid(resume))
    assert.ok(!valid({...resume,token:room.token}))
    assert.ok(!valid({...resume,board:end.board}))
    assert.ok(!valid({...resume,table:undefined}))
    const blocked=t.mock.method(book,'write',()=>false)
    assert.equal(rememberRoom(end),false)
    assert.equal(loadRoom().resume.table,room.table)
    blocked.mock.restore()
    assert.ok(rememberRoom(end))
    assert.equal(loadRoom().resume.table,room.table)
    const pending={...room,table:'2'.repeat(32),paired:false,invitation:{id:crypto.randomUUID()}}
    assert.ok(rememberRoom(pending),'waiting on another invitation must leave the old seat alone')
    assert.equal(loadRoom().resume.table,room.table)
    let removed=false
    const stop=watchSeatRemoval(()=>{removed=true})
    await book.flush()
    stop()
    assert.equal(removed,true)
    assert.equal(loadRoom().resume,null,'a saved result releases its seat even after the panel closes')
    assert.ok(rememberRoom(end))
    assert.equal(loadRoom().resume,null)
    assert.deepEqual(readMemory('online'),[row])
    assert.deepEqual(readMemory('shared'),[])
    assert.ok(rememberRoom({...end,votes:[1]}))
    assert.equal(loadRoom().resume.table,room.table)
    const last={...end,finished:{id:'9'.repeat(32),at:900}}
    assert.ok(rememberRoom(last))
    assert.ok(keepMemorySeat(last))
    await book.flush()
    assert.equal(loadRoom().resume.table,room.table,'a pending rematch supersedes the old result')
  }finally{book.close()}
})
