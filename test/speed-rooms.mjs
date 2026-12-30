import assert from 'node:assert/strict'
import test from 'node:test'
import {roomApi} from '../lib/rooms.ts'
import {newResultId} from '../lib/results.ts'
import {think} from '../lib/speed/cpu.ts'
import {play,position} from './speed-fixture.mjs'
import {storage} from './room-db.mjs'

function setup(t){
  const db=storage()
  t.after(()=>db.close())
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const pass=ms=>{now+=ms}
  const send=async(seat,op,fields={})=>{
    const token=String(seat+1).repeat(48)
    const response=await roomApi(new Request('https://board.example/api/room',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op,token,sp:1,...fields})
    }),db)
    const text=await response.text()
    assert.match(response.headers.get('cache-control'),/no-store/)
    assert.ok(!text.includes(token))
    assert.doesNotMatch(text,/"(host|guest|hostPlayer|guestPlayer|packs|key|reserved|controllers|token|owner|friendship)":/)
    return {...JSON.parse(text),http:response.status}
  }
  const create=(key=newResultId())=>send(0,'create',{kind:'speed',key})
  const join=r=>send(1,'join',{code:r.code})
  const address=({table,code})=>({code,table})
  const read=(s,r)=>send(s,'read',address(r))
  const act=(r,type,values={})=>send(r.seat,'speed',{...address(r),move:{type,round:r.round,generation:r.generation,...values}})
  const put=(r,slot,pile)=>act(r,'play',{play:play(r.board,r.seat,slot,pile)})
  const views=r=>Promise.all([read(0,r),read(1,r)])
  async function setPosition(r,m){
    await db.prepare("UPDATE rooms SET state=json_set(state,'$.match',json(?)),revision=revision+1 WHERE code=?").bind(JSON.stringify(m),r.code).run()
    return views(r)
  }
  async function start(m){
    const a=await create(),b=await join(a)
    assert.equal(b.http,200)
    assert.equal((await act(a,'ready')).http,200)
    assert.equal((await act(b,'ready')).http,200)
    pass(3000)
    return m?setPosition(a,m):views(a)
  }
  return {db,send,pass,create,join,read,act,put,views,start}
}

test('番号参加は2人まで。作成・参加の再送、旧版、本人、卓、取り消しを検査する',async t=>{
  const {send,create,join,read}=setup(t),key=newResultId()
  assert.equal((await send(0,'create',{kind:'speed',key,sp:undefined})).error,'update')
  assert.equal((await create('bad')).error,'invalid')
  const [a,same]=await Promise.all([create(key),create(key)])
  assert.equal(a.http,200)
  assert.match(a.code,/^\d{6}$/)
  assert.match(a.table,/^[0-9a-f]{32}$/)
  assert.equal(a.table,same.table)
  assert.equal(a.game.kind,'speed')
  assert.equal(a.seat,0)
  assert.equal(a.board,null)
  assert.equal((await send(1,'join',{code:a.code,sp:0})).error,'update')
  assert.equal((await read(1,a)).error,'denied')
  assert.equal((await send(1,'join',{code:a.code,table:newResultId()})).error,'conflict')
  const b=await join(a)
  assert.equal(b.seat,1)
  assert.equal(b.generation,(await join(a)).generation)
  assert.equal((await read(0,{...a,table:newResultId()})).error,'missing')
  assert.equal((await send(2,'join',{code:a.code})).error,'full')
  assert.equal((await send(0,'cancel',{code:a.code,table:a.table})).error,'conflict')
  const another=await create()
  assert.ok((await send(0,'cancel',{code:another.code,table:another.table})).closed)
  assert.equal((await read(0,another)).error,'missing')
})

test('世代を取得し直す。準備・カウント中は伏せ、他の席や旧画面からの操作を拒否',async t=>{
  const {create,join,read,act,pass}=setup(t)
  const a=await create(),b=await join(a),key=newResultId()
  const current=await act(a,'take',{key})
  assert.equal(current.generation,key)
  assert.equal((await act(a,'take',{key})).version,current.version)
  assert.equal((await act(a,'take',{key:newResultId()})).error,'replaced')
  assert.equal((await act(a,'ready')).error,'replaced')
  assert.equal((await act({...current,seat:1},'ready')).error,'replaced')
  assert.equal((await act(current,'ready',{round:'1'})).error,'invalid')
  const waiting=await act(current,'ready')
  assert.equal(waiting.board,null)
  assert.equal(waiting.status,'standby')
  assert.deepEqual(waiting.ready,[0])
  const both=await act(b,'ready')
  assert.equal(both.board,null)
  assert.equal(both.starts-both.now,3000)
  pass(2999)
  assert.equal((await read(0,a)).board,null)
  assert.equal((await act(b,'play',{play:play(position([5],[4]),1,0,0)})).error,'conflict')
  pass(1)
  const live=await read(1,a)
  assert.equal(live.status,'playing')
  assert.deepEqual(live.board.stock,[21,21])
  assert.equal((await act(live,'play',{play:{}})).error,'invalid')
  assert.equal((await act(live,'play',{play:{...play(live.board,1,0,0),pile:'0'}})).error,'invalid')
  assert.ok(!JSON.stringify(live).includes(key))
})

test('同時に別々の台へ置ける。更新後は同じ数字で置けても古い選択を拒否',async t=>{
  const {start,put,views,act}=setup(t)
  const [a,b]=await start(position([5,9,13],[4,24]))
  const ok=await Promise.all([put(a,0,0),put(b,1,1)])
  assert.equal(ok.filter(r=>r.http===200).length,2)
  const [red,black]=await views(a)
  assert.deepEqual(red.board.piles,[5,24])
  assert.deepEqual(red.board,black.board)
  assert.equal((await put(a,0,0)).error,'conflict')
  assert.equal((await put(red,1,1)).error,'illegal')
  assert.equal((await put(red,1,0)).http,200)
  assert.equal((await put(black,0,0)).error,'conflict')
  assert.equal((await act(red,'quit',{round:2})).error,'conflict')
})

test('同じ台の先着は1枚だけ。再配りの手動予約は操作番号で切り分け、相手に見せない',async t=>{
  const {start,put,views,read,act,pass}=setup(t)
  const [a,b]=await start(position([5,9],[4,24]))
  assert.deepEqual((await Promise.all([put(a,0,0),put(b,0,0)])).map(r=>r.http).sort(),[200,409])
  const [c,d]=await start(position([17],[24,40]))
  const jam=await put(d,0,1)
  assert.ok(jam.board.stuck)
  assert.equal((await put(c,0,0)).error,'conflict')
  const host=await read(0,c)
  assert.equal((await put(host,0,1)).error,'illegal')
  assert.equal((await put(host,0,0)).http,200)
  assert.equal((await put(host,0,0)).error,'conflict')
  const guest=await read(1,d)
  assert.deepEqual(guest.board.hands,jam.board.hands)
  assert.ok(!JSON.stringify(guest).includes(host.generation))
  assert.deepEqual(guest.board.ready,[true,false])
  const pair=await put(guest,1,1)
  assert.equal(pair.board.flipAt-pair.now,1000)
  pass(999)
  assert.equal((await read(0,c)).game.outcome,null)
  pass(1)
  const [end1,end2]=await views(c)
  assert.equal(end1.board.winner,'draw')
  assert.equal(end1.game.outcome.winner,null)
  assert.deepEqual(end1.finished,end2.finished)
  assert.deepEqual(end1.board,end2.board)
  assert.equal((await act(end2,'quit')).error,'conflict')
})

test('実際の手を重ねて決着。投票を再送または復帰しても次の試合を1回だけ始める',async t=>{
  const {start,views,act,pass,read}=setup(t)
  let pair=await start()
  for(let i=0;i<120&&!pair[0].finished;i++){
    const {board}=pair[0]
    if(board.flipAt!==null)pass(1100)
    else{
      const seat=think(board,i%2,'normal')?i%2:1-i%2
      const result=await act(pair[seat],'play',{play:think(board,seat,'hard')})
      assert.equal(result.http,200)
    }
    pair=await views(pair[0])
    assert.deepEqual(pair[0].board,pair[1].board)
  }
  const [a,b]=pair
  assert.ok(a.finished)
  assert.deepEqual(a.finished,b.finished)
  const vote=await act(b,'again')
  assert.deepEqual(vote.votes,[1])
  assert.equal((await act(b,'again')).version,vote.version)
  assert.deepEqual((await read(1,a)).votes,[1])
  const next=await act(a,'again')
  assert.equal(next.round,a.round+1)
  assert.equal(next.board,null)
  assert.equal(next.status,'standby')
  assert.equal((await act(a,'again')).error,'conflict')
  const quit=await act(next,'quit')
  assert.equal(quit.game.outcome.winner,1)
  assert.equal(quit.board.winner,1)
  assert.notEqual(quit.finished.id,a.finished.id)
})

test('番号を再利用しても以前の試合からの操作は届かない',async t=>{
  const {start,db,put,read}=setup(t)
  const [a]=await start(position([5],[4]))
  await db.prepare("UPDATE rooms SET state=json_set(state,'$.table',?) WHERE code=?").bind(newResultId(),a.code).run()
  assert.equal((await put(a,0,0)).error,'conflict')
  assert.equal((await read(1,a)).error,'missing')
})
