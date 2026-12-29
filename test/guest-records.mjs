import test from 'node:test'
import assert from 'node:assert/strict'
import {games} from '../lib/game.ts'
import {start,surrender} from '../lib/local.ts'
import {localResult} from '../lib/results.ts'
import {loadResults,saveResult,pendingPrefix} from '../lib/resultStore.ts'
import {begin,finish,move,pack} from '../lib/mahjong/session.ts'
import {readAll} from '../lib/mahjong/record.ts'
import {loadSession,save,archive,recordReader,storageKey} from '../lib/mahjong/storage.ts'
import {lastOpponent,rememberOpponent,savedPractice,savedShared,savedSoloGames,saveSuspended} from '../lib/player/localGames.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {loadRoom,roomSummary,roomData,rememberRoom,rememberTicket,keepPokerSeat,keepHockeySeat,cancelSeat,clearRoom,ticketFor} from '../lib/roomResume.ts'

const result=kind=>localResult(surrender(start(kind,kind==='go'?9:undefined,{human:0,level:'normal'})))
const session=begin({mode:'cpu',seat:0,people:1,level:'normal'})
const finished=finish(move(session,0,'resign'))
const live={code:'123456',game:{kind:'chess',board:['private']},paired:true,token:'A',line:{steps:[]},expires:Date.now()+86400000}

function oldStorage(t){
  const prior=result('chess')
  const data=new Map([
    [pendingPrefix+prior.id,JSON.stringify(prior)],
    [storageKey('cpu'),JSON.stringify(pack(session))],
    [storageKey('result-'+finished.id),JSON.stringify(finished)],
    ['banbiyori-seat-v1',JSON.stringify(live)],['seat-'+live.code,JSON.stringify(live.token)]
  ])
  const accesses=[]
  const store={
    get length(){return data.size},key:n=>[...data.keys()][n],getItem:k=>data.get(k)??null,
    setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)
  }
  for(const name of ['localStorage','sessionStorage','indexedDB']){
    const before=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,get(){
      accesses.push(name)
      return name==='indexedDB'?undefined:store
    }})
    t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else delete globalThis[name]})
  }
  return accesses
}

test('ゲストは終局、旧版の棋譜・中断・席の読込を永続領域に通さない',async t=>{
  const accesses=oldStorage(t)
  for(const game of games){
    await saveResult(result(game))
    saveSuspended(start(game))
    saveSuspended(start(game,undefined,{level:'easy',human:1}))
    assert.equal(savedPractice(game),null)
  }
  assert.equal(savedShared(),null)
  assert.deepEqual(savedSoloGames(),[])
  save(session)
  archive(finished)
  assert.deepEqual((await loadResults()).rows,[])
  assert.deepEqual(readAll(recordReader()),[])
  assert.equal(loadSession('cpu'),null)
  assert.equal(loadRoom().resume,null)
  assert.equal(ticketFor(live.code),null)
  assert.deepEqual(accesses,[])
})

test('ゲストのCPU設定は強さと手番だけを保存し、対局の情報を含めない',t=>{
  oldStorage(t)
  const cpu={level:'hard',human:1}
  rememberOpponent('shogi',{...cpu,history:['private'],id:'dont-store'})
  assert.deepEqual(lastOpponent('shogi'),cpu)
  assert.deepEqual(JSON.parse(localStorage.getItem('banbiyori-settings-v1-shogi')),cpu)
})

test('10ゲームとも復帰用の情報に盤面・棋譜・名前を含めず、終局時に復帰だけを解除する',t=>{
  const accesses=oldStorage(t)
  for(const kind of [...games,'mahjong','daifugo','poker','hockey','tag']){
    const extra=kind==='mahjong'||kind==='daifugo'||kind==='poker'||kind==='hockey'||kind==='tag'?{table:'b'.repeat(32)}:{}
    const room={...live,...extra,...kind==='tag'?{tg:1}:kind==='hockey'?{hk:1,rink:{score:[2,3]}}:{},game:{...live.game,kind},opponent:{name:'相手'}}
    const seat={...extra,game:{kind},code:room.code,token:room.token,expires:room.expires}
    assert.deepEqual(roomData(room,false),seat)
    assert.ok(rememberTicket(room.code,room.token))
    assert.equal(ticketFor(room.code),room.token)
    assert.ok(rememberRoom(room))
    assert.deepEqual(loadRoom().resume,seat)
    assert.ok(rememberRoom({...room,game:{kind,outcome:true}}))
    assert.equal(loadRoom().resume,null)
    assert.equal(ticketFor(room.code),null)
    assert.equal(room.token,'A')
    assert.ok(rememberRoom({...room,round:2}))
    assert.deepEqual(loadRoom().resume,seat)
    cancelSeat(room)
    assert.equal(ticketFor(room.code),null)
  }
  assert.deepEqual(accesses,[])
})

test('ホッケーの再戦を申し込んだゲストは新しい試合の席だけを取り戻せる',t=>{
  const accesses=oldStorage(t)
  const finished={...live,hk:1,table:'c'.repeat(32),seat:0,round:1,status:'over',votes:[],
    game:{kind:'hockey',outcome:{winner:1}},rink:{score:[2,5]}}
  keepHockeySeat(finished)
  assert.deepEqual(loadRoom().resume,roomData(finished,false))
  assert.equal(ticketFor(finished.code),finished.token)
  // A first voter can return to the wait without seeing any old score.
  rememberRoom({...finished,votes:[0]})
  assert.equal(ticketFor(finished.code),finished.token)
  assert.deepEqual(loadRoom().resume,roomData(finished,false))
  // Only an opponent voted. Our unconfirmed seat is no longer resumable.
  rememberRoom({...finished,votes:[1]})
  assert.equal(ticketFor(finished.code),null)
  keepHockeySeat(finished)
  const next={...finished,status:'standby',game:{kind:'hockey'},round:2}
  rememberRoom(next)
  assert.deepEqual(loadRoom().resume,roomData(next,false))
  clearRoom(next)
  keepHockeySeat({...finished,status:'closed'})
  assert.equal(ticketFor(next.code),null)
  assert.deepEqual(accesses,[])
})

test('ポーカーの再戦を待つゲストは同じ画面で席だけに戻れる。投票前の終局や他人の票では消す',t=>{
  const accesses=oldStorage(t)
  const r={...live,pk:1,table:'b'.repeat(32),seat:1,votes:[1],game:{kind:'poker',outcome:true},
    view:{hand:[2,5],shown:[[2,5]]},names:['a','b'],record:{delta:100}}
  assert.ok(rememberRoom(r))
  assert.equal(ticketFor(r.code),r.token)
  assert.deepEqual(roomSummary(),{game:{kind:'poker'},code:r.code,table:r.table,expires:r.expires})
  assert.deepEqual(loadRoom().resume,{...roomSummary(),token:r.token})
  assert.ok(rememberRoom({...r,votes:[0]}))
  assert.equal(roomSummary(),null)
  assert.equal(ticketFor(r.code),null)
  assert.deepEqual(accesses,[])
})

test('ゲストの再戦投票中に別の人の票を受信しても、同じハンドの復帰用の鍵を消さない',t=>{
  const accesses=oldStorage(t)
  const now={...live,pk:1,table:'c'.repeat(32),seat:1,round:3,version:10,votes:[],
    game:{kind:'poker',outcome:true},view:{hand:[3,7]},record:{delta:30}}
  const other={...now,version:11,votes:[0]}
  keepPokerSeat(now)
  assert.ok(rememberRoom(other))
  assert.equal(ticketFor(now.code),now.token)
  assert.deepEqual(loadRoom().resume,roomData(now,false))
  assert.ok(rememberRoom({...other,round:4}))
  assert.equal(ticketFor(now.code),null)
  keepPokerSeat(now)
  assert.ok(rememberRoom({...other,seat:0,votes:[1]}))
  assert.equal(ticketFor(now.code),null)
  keepPokerSeat(now)
  clearRoom(now)
  assert.ok(rememberRoom(other))
  assert.equal(roomSummary(),null)
  assert.deepEqual(accesses,[])
})

test('復帰ボタンに鍵を渡さず、ホーム滞在中に期限を迎えた鍵も破棄する',t=>{
  const now=Date.now()
  t.mock.method(Date,'now',()=>now)
  rememberRoom({...live,expires:now+1000})
  assert.deepEqual(roomSummary(),{code:live.code,game:{kind:'chess'},expires:now+1000})
  Date.now.mock.mockImplementation(()=>now+1000)
  assert.equal(roomSummary(),null)
  assert.equal(ticketFor(live.code),null)
})

test('古い応答で現在の復帰情報を消さない。失効した席と失敗した参加は引き継がない',()=>{
  rememberRoom(live)
  clearRoom({...live,token:'B'})
  assert.equal(ticketFor(live.code),'A')
  rememberTicket('654321','B')
  clearRoom({code:'654321',token:'B'})
  assert.equal(ticketFor('654321'),null)
  assert.equal(ticketFor(live.code),'A')
  rememberRoom({...live,expires:1})
  assert.equal(ticketFor(live.code),null)
  assert.equal(loadRoom().resume,null)
})

test('会員は本人のBookで棋譜・麻雀・フレンド招待を保持し、ゲストの鍵を使わない',async t=>{
  const accesses=oldStorage(t)
  rememberRoom(live)
  openBook({name:'あお',tag:'0123456789'},[])
  const book=activeBook()
  t.mock.method(book,'flush',async()=>{})
  assert.equal(loadRoom().resume,null)
  assert.equal(ticketFor(live.code),null)
  const cpu={level:'hard',human:1}
  rememberOpponent('shogi',cpu)
  assert.deepEqual(lastOpponent('shogi'),cpu)
  const shared=start('gomoku'),solo=start('shogi',undefined,cpu)
  saveSuspended(shared)
  saveSuspended(solo)
  assert.equal(savedShared().id,shared.id)
  assert.equal(savedSoloGames()[0].id,solo.id)
  saveSuspended(surrender(solo))
  assert.deepEqual(savedSoloGames(),[])
  const r=result('go')
  assert.ok(await saveResult(r))
  assert.equal((await loadResults()).rows[0].id,r.id)
  assert.ok(save(session))
  assert.equal(loadSession('cpu').id,session.id)
  assert.ok(archive(finished))
  assert.equal(readAll(recordReader())[0].id,finished.id)
  assert.equal(loadSession('cpu'),null)
  const inviteId='a'.repeat(32)
  assert.ok(rememberRoom({...live,invitation:{id:inviteId}}))
  assert.deepEqual(loadRoom().resume,{code:live.code,expires:live.expires,game:{kind:'chess'},inviteId})
  assert.deepEqual(accesses,[])
  book.close()
})
