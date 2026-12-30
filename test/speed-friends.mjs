import {newResultId} from '../lib/results.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomApi} from '../lib/rooms.ts'

const base='https://board.example'
async function setup(t){
  const clock=1800000000000
  t.mock.method(Date,'now',()=>clock)
  const db=storage(),alerts=[]
  t.after(()=>db.close())
  const users=await Promise.all([1,2,3].map(async n=>{
    const user={userId:'friend-qa-'+n,email:'test-'+n+'@example.invalid'}
    return {user,...await actorFor(user)}
  }))
  async function send(actor,body,where='friends',extra={}){
    const headers={origin:base,'content-type':'application/json'}
    if(actor)headers[profileHeader]=actor.tag
    const request=new Request(base+'/api/'+where,{method:'POST',headers:{...headers,...extra},body:JSON.stringify(body)})
    const res=where==='room'?await roomApi(request,db,actor,(...args)=>alerts.push(args)):where==='player'?
      await playerApi(request,db,actor?.user):await friendsApi(request,db,actor?.user)
    assert.match(res.headers.get('cache-control'),/no-store/)
    const text=await res.text()
    for(const u of users)assert.ok(!text.includes(u.owner)&&!text.includes(u.user.userId)&&!text.includes(u.user.email))
    return {...JSON.parse(text),http:res.status}
  }
  const [a,b,c]=users
  for(const [i,actor] of users.entries())assert.equal((await send(actor,{op:'start',name:'つばめ'+(i===2?1:i)},'player')).http,200)
  const list=async actor=>(await send(actor,{op:'list'})).contacts
  const room=(actor,op,fields={})=>send(actor,{op,sp:1,edition:2,...fields},'room')
  const ids=[]
  for(const person of [b,c]){
    await send(a,{op:'request',tag:person.tag})
    const [{id}]=await list(person)
    assert.equal((await send(person,{op:'accept',id})).http,200)
    ids.push(id)
  }
  alerts.length=0
  const invite=(i=0,key=newResultId())=>room(a,'invite',{kind:'speed',friendId:ids[i],key})
  const answer=(person,op,inviteId)=>room(person,op,{inviteId})
  const act=(person,r,type)=>room(person,'speed',{code:r.code,table:r.table,move:{type,round:r.round,generation:r.generation}})
  const info=async person=>(await list(person))[0].invite
  return {a,b,c,ids,send,room,invite,answer,act,info,alerts}
}

test('本人同士だけが招待から入室。再送で通知せず、再戦の合意で同じ部屋に戻る',async t=>{
  const {a,b,c,invite,room,answer,act,info,alerts}=await setup(t)
  const key=newResultId(),host=await invite(0,key)
  assert.equal(host.http,200)
  assert.equal((await invite(0,key)).table,host.table)
  assert.equal((await invite(1,key)).error,'conflict')
  assert.equal((await invite()).error,'alreadyInvited')
  assert.deepEqual(alerts,[[b.tag,a.tag,{type:'invite',game:'speed'}]])
  const {id,status,kind}=await info(b)
  assert.equal(kind,'speed')
  assert.equal(status,'received')
  assert.equal((await room(b,'join',{code:host.code})).http,403)
  assert.equal((await answer(c,'acceptInvite',id)).http,403)
  assert.equal((await room(b,'acceptInvite',{inviteId:id,sp:0})).error,'update')
  const [guest,retry]=await Promise.all([answer(b,'acceptInvite',id),answer(b,'acceptInvite',id)])
  for(const seat of [guest,retry]){
    assert.equal(seat.http,200)
    assert.equal(seat.seat,1)
    assert.equal(seat.table,host.table)
    assert.equal(seat.generation,guest.generation)
    assert.equal(seat.version,guest.version)
  }
  assert.equal(alerts.length,1)
  assert.equal((await answer(b,'acceptInvite',id)).version,guest.version)
  assert.equal((await info(b)).status,'playing')
  const live=await answer(a,'openInvite',id)
  assert.equal(live.opponent.tag,b.tag)
  assert.equal((await act(a,live,'quit')).http,200)
  assert.equal(await info(b),undefined)
  assert.deepEqual((await act(b,guest,'again')).votes,[1])
  assert.equal((await act(a,live,'again')).round,2)
  assert.equal((await answer(a,'openInvite',id)).table,host.table)
  assert.equal((await info(b)).status,'playing')
})

test('1人が再戦に投票していても、別の招待やフレンド解除があれば再戦できない',async t=>{
  const {a,b,send,ids,invite,answer,act}=await setup(t)
  const host=await invite(),guest=await answer(b,'acceptInvite',host.invitation.id)
  await act(b,guest,'quit')
  assert.deepEqual((await act(a,host,'again')).votes,[0])
  const second=await invite()
  assert.equal(second.http,200)
  assert.equal((await act(b,guest,'again')).error,'noRematch')
  assert.equal((await send(b,{op:'remove',id:ids[0]})).http,200)
  assert.equal((await answer(b,'acceptInvite',second.invitation.id)).error,'inviteGone')
  assert.equal((await act(b,guest,'again')).error,'noRematch')
})
