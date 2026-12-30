import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {roomApi} from '../lib/rooms.ts'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {rank} from '../lib/daifugo/cards.ts'
import {newRound,act,resolvePair} from '../lib/memory/session.ts'

const host='a'.repeat(48),guest='b'.repeat(48),stranger='c'.repeat(48)
const origin='https://board.example'
test('seat actions are independent of storage, including the exact reveal deadline',()=>{
  const g=newRound(1)
  assert.equal(act(g,'move',0,1,100),'turn')
  const one=act(g,'move',0,0,100)
  const pair=g.match.deck.findIndex((card,i)=>i>0&&rank(card)===rank(g.match.deck[0]))
  const two=act(one,'move',pair,0,300)
  assert.equal(two.settleAt,2300)
  assert.equal(act(two,'move',2,0,1000),'conflict')
  assert.equal(act(two,'resign',undefined,1,2200),'conflict')
  assert.equal(resolvePair(two,2299),two)
  const scored=resolvePair(two,2300)
  assert.deepEqual(scored.match.scores,[1,0])
  assert.equal(resolvePair(scored,2301),scored)
  const ended=act(scored,'resign',undefined,0,2400)
  assert.equal(ended.game.outcome.winner,1)
  const voted=act(ended,'rematch',undefined,0,2500)
  assert.equal(act(voted,'rematch',undefined,0,2600),voted)
  const second=act(voted,'rematch',undefined,1,2700)
  assert.equal(second.round,2)
  assert.equal(second.match.turn,1)
  assert.equal(second.finished,undefined)
  assert.equal(g.game.outcome,null)
  assert.deepEqual(g.match.scores,[0,0])
})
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
  const call=(actor,op,{code,table,version}={},args={})=>send(actor,op,{mm:1,kind:'memory',code,table,version,...args})
  const state=async code=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
  const advance=(ms=2500)=>{now+=ms}
  return {call,state,advance,send}
}

test('only current seats may reveal a hidden card and only once per turn',async t=>{
  const {call,state,advance}=setup(t)
  assert.equal((await call(host,'create',{}, {mm:undefined})).error,'update')
  const room=await call(host,'create')
  assert.equal(room.mm,1)
  assert.equal(room.seat,0)
  assert.equal(room.paired,false)
  assert.deepEqual(room.board.cards,Array(24).fill(null))
  assert.equal((await call(guest,'join',room,{mm:undefined})).error,'update')
  assert.equal((await call(host,'move',room,{move:0})).error,'conflict')
  const paired=await call(guest,'join',{code:room.code})
  assert.equal(paired.seat,1)
  assert.equal((await call(stranger,'join',paired)).error,'full')
  assert.equal((await call(stranger,'read',paired)).error,'denied')
  assert.equal((await call(host,'read',paired,{table:'x'})).error,'missing')
  assert.equal((await call(host,'move',paired,{table:'x',move:0})).error,'conflict')
  assert.equal((await call(guest,'move',paired,{move:0})).error,'turn')
  assert.equal((await call(host,'move',paired,{move:'1'})).error,'invalid')
  const {deck}=(await state(room.code)).match
  const one=await call(host,'move',paired,{move:0})
  assert.deepEqual(one.board.cards,[deck[0],...Array(23).fill(null)])
  assert.deepEqual((await call(guest,'read',one)).board,one.board)
  assert.equal((await call(host,'move',one,{move:0})).error,'invalid')
  assert.equal((await call(host,'move',paired,{move:1})).error,'conflict')
  const miss=deck.findIndex(card=>rank(card)!==rank(deck[0]))
  const two=await call(host,'move',one,{move:miss})
  assert.equal(two.tick,true)
  assert.deepEqual(two.board.cards.filter(x=>x!==null),[deck[0],deck[miss]])
  assert.equal((await call(host,'move',two,{move:2})).error,'conflict')
  assert.equal((await call(guest,'resign',two)).error,'conflict')
  advance(1000)
  assert.deepEqual((await call(guest,'tick',two)).board,two.board)
  advance()
  const next=await call(host,'read',two)
  assert.equal(next.board.turn,1)
  assert.deepEqual(next.board.cards,room.board.cards)
  assert.equal(next.board.misses,1)
  assert.equal((await call(host,'move',next,{move:0})).error,'turn')
  const ended=await call(host,'resign',next)
  assert.deepEqual(ended.game.outcome,{winner:1,reason:'投了'})
  assert.deepEqual((await call(guest,'read',ended)).finished,ended.finished)
})

test('concurrent checks resolve only once, leave holes, finish and alternate the lead by agreement',async t=>{
  const {call,state,advance}=setup(t)
  let current=await call(guest,'join',await call(host,'create'))
  const {deck}=(await state(current.code)).match
  const pairs=Object.values(Object.groupBy(deck.map((_,i)=>i),i=>rank(deck[i])))
  for(const [i,[a,b]] of pairs.entries()){
    const one=await call(host,'move',current,{move:a})
    const two=await call(host,'move',one,{move:b})
    assert.equal(two.board.match,true)
    advance()
    if(!i){
      const updates=await Promise.all([call(host,'tick',two),call(guest,'read',two)])
      assert.ok(updates.some(r=>r.version===two.version+1))
    }
    current=await call(guest,'read',two)
    assert.equal(current.version,two.version+1)
    assert.deepEqual(current.board.scores,[i+1,0])
    assert.equal(current.board.turn,0)
    assert.equal(current.board.cards[a],'taken')
    assert.equal(current.board.cards[b],'taken')
    assert.equal(current.board.attempts,i+1)
    if(!i)assert.equal((await call(host,'move',current,{move:b})).error,'invalid')
  }
  assert.equal(current.board.over,true)
  assert.equal(current.game.outcome.winner,0)
  assert.match(current.finished.id,/^[a-f0-9]{32}$/)
  const first=await call(guest,'rematch',current)
  assert.deepEqual(first.votes,[1])
  assert.deepEqual(first.finished,current.finished)
  assert.equal((await call(host,'rematch',current)).error,'conflict')
  const again=await call(host,'rematch',first)
  assert.equal(again.round,2)
  assert.equal(again.board.turn,1)
  assert.equal(again.finished,undefined)
  assert.deepEqual(again.board.scores,[0,0])
  assert.equal(again.game.outcome,null)
  assert.notDeepEqual((await state(again.code)).match.deck,deck)
})

test('cancellation and expiration cannot act on a replacement table',async t=>{
  const {call,advance}=setup(t)
  const room=await call(host,'create')
  assert.equal((await call(host,'cancel',room,{table:undefined})).error,'conflict')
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
    const user={userId:'test-memory-'+i,email:i+'@example.invalid'}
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
  assert.equal((await call(b,'acceptInvite',{},{inviteId,mm:undefined})).error,'update')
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
