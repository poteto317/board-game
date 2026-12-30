import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {roomApi} from '../lib/rooms.ts'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {simulate} from '../lib/billiards/physics.ts'

const host='a'.repeat(48),guest='b'.repeat(48),stranger='c'.repeat(48)
const origin='https://board.example'
const shot={dx:1,dy:0,power:60}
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
  const call=(actor,op,{code,table,version}={},args={})=>send(actor,op,{bl:1,kind:'billiards',code,table,version,...args})
  const state=async code=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
  const advance=(ms=2500)=>{now+=ms}
  return {call,state,advance,send}
}

test('the server checks the seat before the input and plays each shot once',async t=>{
  const {call}=setup(t)
  assert.equal((await call(host,'create',{},{bl:undefined})).error,'update')
  const room=await call(host,'create')
  assert.deepEqual([room.bl,room.seat,room.paired,room.board.balls.length],[1,0,false,16])
  assert.equal((await call(guest,'join',room,{bl:undefined})).error,'update')
  assert.equal((await call(host,'move',room,{move:shot})).error,'conflict')
  const paired=await call(guest,'join',{code:room.code})
  assert.equal(paired.seat,1)
  const bad={move:{dx:9,dy:9,power:900}}
  assert.equal((await call(stranger,'move',paired,bad)).error,'denied')
  assert.equal((await call(guest,'move',paired,bad)).error,'turn')
  assert.equal((await call(host,'move',{...paired,version:0},bad)).error,'conflict')
  assert.equal((await call(host,'move',{...paired,table:'x'},bad)).error,'conflict')
  assert.equal((await call(host,'move',paired,bad)).error,'invalid')
  assert.equal((await call(host,'move',paired,{move:{...shot,x:200,y:200}})).error,'invalid')
  const next=await call(host,'move',paired,{move:shot})
  assert.equal(next.board.shots,1)
  assert.deepEqual(simulate(next.last.before,next.last.shot).balls,next.board.balls)
  assert.equal(next.last.n,1)
  assert.equal((await call(host,'move',paired,{move:shot})).error,'conflict')
  assert.deepEqual((await call(guest,'read',next)).board,next.board)
  const ended=await call(guest,'resign',next)
  assert.deepEqual(ended.game.outcome,{winner:0,reason:'投了'})
  const first=await call(guest,'rematch',ended)
  assert.deepEqual(first.votes,[1])
  // Voting again changes nothing, so the other player's vote cannot conflict.
  assert.equal((await call(guest,'rematch',first)).version,first.version)
  assert.deepEqual(first.finished,ended.finished)
  const again=await call(host,'rematch',first)
  assert.deepEqual([again.round,again.board.turn,again.board.shots,again.game.outcome],[2,1,0,null])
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
    const user={userId:'test-billiards-'+i,email:i+'@example.invalid'}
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
  assert.equal((await call(b,'acceptInvite',{},{inviteId,bl:undefined})).error,'update')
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
