import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {roomApi} from '../lib/rooms.ts'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roll} from '../lib/bowling/physics.ts'
import {act,newRound} from '../lib/bowling/session.ts'

const host='a'.repeat(48),guest='b'.repeat(48),stranger='c'.repeat(48)
const origin='https://board.example'
const shot={x:0,aim:2.5,curve:0,power:60}
function setup(t){
  const db=storage()
  t.after(()=>db.close())
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  async function send(actor,op,body={},route='room'){
    const signed=typeof actor!=='string'
    const headers={origin,'content-type':'application/json'}
    if(signed)headers[profileHeader]=actor.tag
    const req=new Request(origin+'/api/'+route,{method:'POST',headers,
      body:JSON.stringify({op,...(signed?{}:{token:actor}),...body})})
    const response=route==='friends'?await friendsApi(req,db,actor.user):route==='player'?
      await playerApi(req,db,actor.user):await roomApi(req,db,signed?actor:null)
    const text=await response.text()
    if(route==='room'){
      assert.match(response.headers.get('cache-control'),/no-store/)
      assert.doesNotMatch(text,/"(deck|token|host|guest|matchState|settleAt|hostPlayer|guestPlayer)"|member:|@example|[0-9a-f]{48}/)
    }
    return JSON.parse(text)
  }
  const call=(actor,op,{code,table,version}={},args={})=>send(actor,op,{bw:1,kind:'bowling',code,table,version,...args})
  const state=async code=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
  const advance=(ms=2500)=>{now+=ms}
  return {call,state,advance,send}
}

test('the server checks the seat before the input and throws each ball once',async t=>{
  const {call}=setup(t)
  assert.equal((await call(host,'create',{},{bw:undefined})).error,'update')
  const room=await call(host,'create')
  assert.deepEqual([room.bw,room.seat,room.paired,room.board.rolls.length],[1,0,false,2])
  assert.equal((await call(guest,'join',room,{bw:undefined})).error,'update')
  assert.equal((await call(host,'move',room,{move:shot})).error,'conflict')
  const paired=await call(guest,'join',{code:room.code})
  assert.equal(paired.seat,1)
  const bad={move:{x:99,aim:99,curve:.5,power:900}}
  assert.equal((await call(stranger,'move',paired,bad)).error,'denied')
  assert.equal((await call(guest,'move',paired,bad)).error,'turn')
  assert.equal((await call(host,'move',{...paired,version:0},bad)).error,'conflict')
  assert.equal((await call(host,'move',{...paired,table:'x'},bad)).error,'conflict')
  assert.equal((await call(host,'move',paired,bad)).error,'invalid')
  const next=await call(host,'move',paired,{move:shot})
  assert.equal(next.board.n,1)
  // The thrown values include the scatter and replay the same fall.
  assert.ok(Math.abs(next.last.shot.aim-shot.aim)<=1.36)
  assert.equal(roll(next.last.before,next.last.shot).down.length,next.last.knocked)
  assert.equal((await call(host,'move',paired,{move:shot})).error,'conflict')
  assert.deepEqual((await call(guest,'read',next)).board,next.board)
  const ended=await call(guest,'resign',next)
  assert.deepEqual(ended.game.outcome,{winner:0,reason:'投了'})
  const first=await call(guest,'rematch',ended)
  assert.deepEqual(first.votes,[1])
  // Voting again changes nothing, so the other player's vote cannot conflict.
  assert.equal((await call(guest,'rematch',first)).version,first.version)
  const again=await call(host,'rematch',first)
  assert.deepEqual([again.round,again.board.turn,again.board.n,again.game.outcome],[2,1,0,null])
  assert.equal(again.last,undefined)
})

test('closing and expiry cannot act on a replacement table',async t=>{
  const {call,advance}=setup(t)
  const room=await call(host,'create')
  assert.equal((await call(guest,'cancel',room)).error,'denied')
  assert.deepEqual(await call(host,'cancel',room),{closed:true})
  assert.equal((await call(guest,'join',room)).error,'missing')
  const expired=await call(host,'create')
  advance(86400001)
  assert.equal((await call(guest,'join',expired)).error,'missing')
})

test('only invited friends can accept, withdraw and start a private rematch',async t=>{
  const {call,send}=setup(t)
  async function register(i){
    const user={userId:'test-bowling-'+i,email:i+'@example.invalid'}
    const actor={user,...await actorFor(user)}
    await send(actor,'start',{name:'プレイヤー'+i},'player')
    return actor
  }
  const a=await register(1),b=await register(2)
  await send(a,'request',{tag:b.tag},'friends')
  const [{id}]=(await send(b,'list',{},'friends')).contacts
  await send(b,'accept',{id},'friends')
  const invite=()=>call(a,'invite',{},{friendId:id})
  const room=await invite()
  const inviteId=room.invitation.id
  assert.equal((await call(b,'join',room)).error,'denied')
  assert.equal((await call(b,'acceptInvite',{},{inviteId,bw:undefined})).error,'update')
  assert.equal((await call(a,'acceptInvite',{},{inviteId})).error,'denied')
  const paired=await call(b,'acceptInvite',{},{inviteId})
  assert.equal(paired.paired,true)
  assert.equal(paired.opponent.tag,a.tag)
  assert.equal((await call(a,'openInvite',{},{inviteId})).opponent.tag,b.tag)
  const ended=await call(b,'resign',paired)
  const next=await invite()
  assert.equal((await call(a,'rematch',ended)).error,'noRematch')
  assert.deepEqual(await call(a,'cancelInvite',{},{inviteId:next.invitation.id}),{closed:true})
  assert.deepEqual((await call(a,'rematch',ended)).votes,[0])
})

test('the last ball decides a win, a loss or a draw exactly once',()=>{
  const miss={x:18,aim:21,curve:100,power:20}
  const full=score=>Array(20).fill(score)
  for(const [mine,theirs,winner] of [[4,0,0],[0,4,1],[0,0,null]]){
    const round=newRound(1)
    round.match={...round.match,rolls:[full(mine).slice(1),full(theirs)],fresh:false,n:39}
    round.match.rolls[0]=[...Array(18).fill(mine),0]
    const over=act(round,'move',miss,0,9,()=>.5)
    assert.deepEqual(over.game.outcome,{winner,reason:'10フレーム終了'})
    assert.equal(over.finished.at,9)
    assert.equal(act(over,'move',miss,0,10),'invalid')
  }
})
