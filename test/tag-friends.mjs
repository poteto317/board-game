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
const guestToken='f'.repeat(48)
async function setup(t){
  let clock=1800000000000
  t.mock.method(Date,'now',()=>clock)
  const wait=ms=>{clock+=ms}
  const db=storage(),alerts=[]
  t.after(()=>db.close())
  const users=await Promise.all([1,2,3,4].map(async n=>{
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
  const [a,b,c,d]=users
  for(const [i,actor] of users.entries())assert.equal((await send(actor,{op:'start',name:'つばめ'+(i===2?1:i)},'player')).http,200)
  const list=async actor=>(await send(actor,{op:'list'})).contacts
  const room=(actor,op,fields={})=>send(actor,{op,tg:1,edition:2,...fields},'room')
  const ids=[]
  for(const person of [b,c,d]){
    await send(a,{op:'request',tag:person.tag})
    const [{id}]=await list(person)
    assert.equal((await send(person,{op:'accept',id})).http,200)
    ids.push(id)
  }
  alerts.length=0
  const invite=(i=0,key=newResultId())=>room(a,'invite',{kind:'tag',friendId:ids[i],key})
  const answer=(person,op,inviteId)=>room(person,op,{inviteId})
  const read=(person,r)=>room(person,'read',{code:r.code,table:r.table})
  async function act(person,r,move){
    const view=await read(person,r)
    return room(person,'tag',{...address(view),move})
  }
  const add=(r,i,who=a)=>room(who,'tagInvite',{...address(r),friendId:ids[i]})
  const info=async person=>(await list(person))[0].invite
  const guest=r=>room(null,'join',{code:r.code,token:guestToken})
  return {a,b,c,d,db,ids,send,room,invite,answer,read,act,add,info,guest,alerts,wait}
}
function address(r){
  const {code,table,generation,version}=r
  return {code,table,generation,version}
}

test('招待制の部屋で3人を個別に招待し、本人だけが番号なしで参加・復帰できる',async t=>{
  const {a,b,c,d,ids,invite,room,read,answer,add,info,guest,act,alerts}=await setup(t)
  const key=newResultId(),one=await invite(0,key)
  assert.equal(one.http,200)
  assert.equal(one.privateRoom,true)
  assert.equal((await invite(0,key)).table,one.table)
  assert.equal((await invite()).http,409)
  assert.equal((await guest(one)).http,403)
  assert.equal((await room(b,'join',{code:one.code})).http,403)
  const two=await add(one,1),three=await add(two,2)
  assert.equal(three.pending.length,3)
  assert.deepEqual(alerts,[b,c,d].map(p=>[p.tag,a.tag,{type:'invite',game:'tag'}]))
  const offers=await Promise.all([b,c,d].map(person=>info(person)))
  assert.equal(new Set(offers.map(o=>o.id)).size,3)
  const id=offers[0].id
  assert.equal((await answer(c,'acceptInvite',id)).http,403)
  assert.equal((await answer(b,'openInvite',id)).http,403)
  assert.equal((await answer(b,'cancelInvite',id)).http,403)
  const joined=await answer(b,'acceptInvite',id)
  assert.equal(joined.seat,1)
  assert.equal(joined.waiting,2)
  assert.equal(JSON.stringify(joined).includes(offers[1].id),false)
  for(const friendId of ids)assert.ok(!JSON.stringify(joined).includes(friendId))
  assert.equal((await info(b)).status,'playing')
  assert.equal((await answer(b,'acceptInvite',id)).roster.length,2)
  assert.equal((await answer(b,'openInvite',id)).table,one.table)
  assert.equal((await add(joined,1,b)).http,403)
  await act(b,one,{type:'ready',ready:true})
  assert.equal((await act(a,one,{type:'start'})).http,409)
  for(const [p,o] of [[c,offers[1]],[d,offers[2]]]){
    assert.equal((await answer(p,'acceptInvite',o.id)).http,200)
    assert.equal((await act(p,one,{type:'ready',ready:true})).http,200)
  }
  assert.equal((await read(a,one)).roster.length,4)
  assert.equal((await act(a,one,{type:'start'})).match.runners.length,4)
  assert.equal((await answer(c,'openInvite',offers[1].id)).seat,2)
})

test('番号で参加できる部屋でも招待枠を確保し、辞退、取消、解除、期限切れで枠を返す',async t=>{
  const {a,b,c,d,ids,send,room,read,answer,add,info,guest,wait}=await setup(t)
  const host=await room(a,'create',{kind:'tag',key:newResultId()})
  const full=await add(await add(await add(host,0),1),2)
  assert.equal(full.waiting,3)
  assert.equal((await guest(host)).http,409)
  const invite=(await info(b)).id
  assert.equal((await answer(b,'declineInvite',invite)).closed,true)
  assert.equal((await answer(b,'acceptInvite',invite)).http,404)
  assert.equal((await guest(host)).seat,1)
  const cancelled=(await info(c)).id
  assert.equal((await answer(a,'cancelInvite',cancelled)).closed,true)
  assert.equal((await answer(c,'acceptInvite',cancelled)).http,404)
  const removed=(await info(d)).id
  assert.equal((await send(d,{op:'remove',id:ids[2]})).http,200)
  assert.equal((await read(a,host)).waiting,0)
  assert.equal((await answer(d,'acceptInvite',removed)).http,404)
  const pending=await add(await read(a,host),0)
  assert.equal(pending.waiting,1)
  const until=await info(b)
  wait(until.expires-Date.now()+1000)
  assert.equal((await read(a,host)).waiting,0)
  assert.equal((await answer(b,'acceptInvite',until.id)).http,404)
  assert.equal(await info(b),undefined)
  assert.equal((await add(await read(a,host),0)).waiting,1)
})

test('追加の招待も別ゲームの新規招待や再戦と重複しない',async t=>{
  const {a,c,ids,room,invite,answer,add,info}=await setup(t)
  const first=await room(a,'invite',{kind:'chess',friendId:ids[1]})
  const {code}=first
  const joined=await answer(c,'acceptInvite',first.invitation.id)
  const one=await invite()
  assert.equal((await add(one,1)).http,409)
  const ended=await room(c,'resign',{code,version:joined.version})
  const voted=await room(a,'rematch',{code,version:ended.version})
  const next=await add(one,1)
  assert.equal(next.http,200)
  assert.equal((await room(c,'rematch',{code,version:voted.version})).error,'noRematch')
  assert.equal((await room(c,'invite',{kind:'reversi',friendId:ids[1]})).http,409)
  const {id}=await info(c)
  await answer(c,'acceptInvite',id)
  assert.equal((await room(c,'invite',{kind:'reversi',friendId:ids[1]})).http,409)
})

test('最後の枠に番号参加と追加招待が重なっても定員を守る',async t=>{
  const {room,a,read,add,guest}=await setup(t)
  const host=await room(a,'create',{kind:'tag',key:newResultId()})
  const almost=await add(await add(host,0),1)
  const results=await Promise.all([add(almost,2),guest(host)])
  assert.deepEqual(results.map(s=>s.http).sort(),[200,409])
  const r=await read(a,host)
  assert.equal(r.waiting+r.roster.length,4)
})

test('3人が同時に招待を承諾しても1人1席で揃い、退出した席を再募集できる',async t=>{
  const {a,b,c,d,invite,add,read,answer,info,act}=await setup(t)
  const host=await add(await add(await invite(),1),2)
  const others=[b,c,d]
  const offers=await Promise.all(others.map(info))
  const views=await Promise.all(others.map((p,i)=>answer(p,'acceptInvite',offers[i].id)))
  assert.deepEqual(views.map(s=>s.http),[200,200,200])
  assert.equal(new Set(views.map(v=>v.seat)).size,3)
  assert.equal((await act(c,host,{type:'leave'})).closed,true)
  assert.equal((await answer(c,'openInvite',offers[1].id)).http,404)
  const again=await add(await read(a,host),1)
  assert.equal(again.waiting,1)
  assert.equal(again.roster.length,3)
})

test('未回答の期限ぴったりに空席を返し、承諾済みの席は公開・開始判定とも維持する',async t=>{
  const {room,a,b,c,read,add,answer,info,act,wait,guest}=await setup(t)
  const host=await room(a,'create',{kind:'tag',key:newResultId()})
  const full=await add(await add(await add(host,0),1),2)
  const {expires}=await info(c)
  const id=(await info(b)).id
  await answer(b,'acceptInvite',id)
  await act(b,host,{type:'ready',ready:true})
  wait(expires-Date.now()-1)
  assert.equal((await read(a,full)).waiting,2)
  assert.equal((await guest(full)).error,'full')
  assert.equal((await act(a,host,{type:'start'})).http,409)
  wait(1)
  const ready=await read(a,full)
  assert.equal(ready.waiting,0)
  assert.equal(ready.roster.length,2)
  assert.equal((await answer(b,'openInvite',id)).seat,1)
  const joined=await guest(full)
  assert.equal(joined.seat,2)
  assert.equal((await room(null,'tag',{token:guestToken,...address(joined),move:{type:'ready',ready:true}})).http,200)
  assert.equal((await act(a,host,{type:'start'})).match.runners.length,3)
})

test('満室でなくても期限で招待候補が戻り、部屋の更新番号が同じまま再招待できる',async t=>{
  const {a,b,invite,send,info,wait,read,add}=await setup(t)
  const host=await invite()
  const query={op:'tagCandidates',code:host.code,table:host.table}
  const eligible=async()=>(await send(a,query)).contacts.some(c=>c.player.tag===b.tag)
  wait((await info(b)).expires-Date.now()-1)
  const before=await read(a,host)
  assert.equal(before.waiting,1)
  assert.equal(before.roster.length,1)
  assert.equal(await eligible(),false)
  wait(1)
  const after=await read(a,host)
  assert.equal(after.version,before.version)
  assert.equal(after.waiting,0)
  assert.equal(await eligible(),true)
  assert.equal((await add(after,0)).waiting,1)
})

test('別の画面に操作を移した後は元の待機室から招待を消せない',async t=>{
  const {a,b,c,room,invite,act,add,info,answer,read}=await setup(t)
  const first=await invite(),id=(await info(b)).id
  const current=await act(a,first,{type:'take',key:newResultId()})
  const cancel=r=>room(a,'cancelInvite',{...address(r),inviteId:id})
  assert.equal((await cancel(first)).error,'replaced')
  assert.equal((await cancel({...current,table:newResultId()})).http,409)
  assert.equal((await read(a,first)).waiting,1)
  assert.equal((await cancel(current)).closed,true)
  const extra=await add(await read(a,first),1)
  assert.equal(extra.waiting,1)
  assert.equal((await answer(a,'cancelInvite',(await info(c)).id)).closed,true)
})

test('全員が離れた試合を招待から開く操作と承諾の再送で、1回目から同じ決着を返す',async t=>{
  const {a,b,invite,act,info,answer,read,wait}=await setup(t)
  const host=await invite(),id=(await info(b)).id
  await answer(b,'acceptInvite',id)
  await act(b,host,{type:'ready',ready:true})
  const start=await act(a,host,{type:'start'})
  wait(start.options.seconds*1000+4000)
  const [one,two]=await Promise.all([answer(a,'openInvite',id),answer(b,'acceptInvite',id)])
  assert.ok(one.finished)
  const result=await read(a,host)
  for(const r of [one,two]){
    assert.deepEqual(r.finished,result.finished)
    assert.deepEqual(r.match,result.match)
  }
  assert.equal(one.seat,0)
  assert.equal(two.seat,1)
})

test('同名でも番号で同席した人は主催者の招待候補からだけ除き、退出で再表示する',async t=>{
  const {a,b,c,send,room,act,add,read}=await setup(t)
  const host=await room(a,'create',{kind:'tag',key:newResultId()})
  const query={op:'tagCandidates',code:host.code,table:host.table}
  const candidates=async()=>(await send(a,query)).contacts
  assert.equal((await candidates()).length,3)
  const joined=await room(b,'join',{code:host.code})
  assert.equal(joined.seat,1)
  assert.equal((await send(b,query)).http,409)
  assert.equal((await send(a,{...query,table:newResultId()})).http,409)
  assert.equal((await send(a,{...query,table:undefined})).http,400)
  const list=await candidates()
  assert.equal(list.length,2)
  assert.equal(list.some(item=>item.player.tag===b.tag),false)
  assert.equal(list.find(item=>item.player.tag===c.tag).player.name,joined.roster[1].name)
  assert.equal((await send(a,{op:'list'})).contacts.length,3)
  assert.equal((await add(await read(a,host),0)).error,'alreadyInvited')
  assert.ok((await act(b,host,{type:'leave'})).closed)
  assert.ok((await candidates()).some(item=>item.player.tag===b.tag))
  assert.equal((await add(await read(a,host),0)).http,200)
  assert.equal((await candidates()).some(item=>item.player.tag===b.tag),false)
})

test('番号部屋は招待がある間だけ検索対象にし、作成再送と他ゲームの重複禁止を維持する',async t=>{
  const {a,b,room,db,ids,act,add,read,answer,info,send}=await setup(t)
  const count=async()=>Number((await db.prepare("SELECT count(*) n FROM rooms WHERE friendship='tag'").first()).n)
  const key=newResultId()
  const first=()=>room(a,'create',{kind:'tag',key})
  const host=await first()
  for(let i=0;i<9;i++)assert.equal((await room(a,'create',{kind:'tag',key:newResultId()})).http,200)
  assert.equal(await count(),0)
  assert.equal((await first()).table,host.table)
  const again=async()=>add(await read(a,host),0)
  assert.equal((await again()).waiting,1)
  assert.equal(await count(),1)
  assert.equal((await first()).table,host.table)
  assert.equal((await room(a,'invite',{kind:'chess',friendId:ids[0]})).http,409)
  assert.equal((await answer(b,'declineInvite',(await info(b)).id)).closed,true)
  assert.equal(await count(),0)
  assert.equal((await again()).waiting,1)
  await answer(b,'acceptInvite',(await info(b)).id)
  assert.equal(await count(),1)
  assert.ok((await act(b,host,{type:'leave'})).closed)
  assert.equal(await count(),0)
  assert.equal((await again()).waiting,1)
  assert.equal((await send(b,{op:'remove',id:ids[0]})).http,200)
  assert.equal(await count(),0)
  assert.equal((await first()).table,host.table)
})
