import {recording} from './hockey-film-fixture.mjs'
import {friendPanel} from '../app/friendPanel.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader,tagText} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {normalizeTag} from '../lib/friends/types.ts'
import {roomApi} from '../lib/rooms.ts'
import {games} from '../lib/game.ts'

const base='https://board.example'
const guestToken='f'.repeat(48)
async function setup(t){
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
  const [a,b,c,unset]=users
  for(const actor of [a,b,c])assert.equal((await send(actor,{op:'start',name:'つばめ'},'player')).http,200)
  const list=async actor=>(await send(actor,{op:'list'})).contacts
  const room=(actor,op,fields={})=>send(actor,{op,edition:2,...fields},'room')
  async function pair(){
    assert.equal((await send(a,{op:'request',tag:b.tag})).http,200)
    const [{id}]=await list(b)
    assert.equal((await send(b,{op:'accept',id})).http,200)
    return id
  }
  return {a,b,c,unset,db,send,list,room,pair,alerts}
}

test('Readable friend numbers accept the displayed form, raw, full-width and lower-case',()=>{
  for(const input of ['#A19CD-7B1FE','a19cd7b1fe',' ＃Ａ１９ＣＤ － ７Ｂ１ＦＥ ','A19CD 7b1FE'])assert.equal(normalizeTag(input),'A19CD7B1FE')
  for(const input of [null,{},123,'','A19C','A19CD-7B1FG','XXA19CD7B1FE','A19CD-7B1FE#','A19CD7B1FE0'])assert.equal(normalizeTag(input),'')
})

test('Authentication, exact lookup and minimal public profiles',async t=>{
  const {a,b,c,unset,send,list}=await setup(t)
  assert.equal((await send(null,{op:'list'})).http,401)
  assert.equal((await send(unset,{op:'list'})).http,403)
  assert.equal((await send(a,{op:'list'},'friends',{[profileHeader]:b.tag})).http,403)
  assert.equal((await send(a,{op:'request',tag:b.tag},'friends',{origin:'https://elsewhere.example'})).http,403)
  for(const tag of [null,'*',b.tag.slice(0,5),'#'+b.tag+'0',a.tag])assert.equal((await send(a,{op:'request',tag})).http,400)
  assert.equal((await send(a,{op:'find',tag:unset.tag})).http,404)
  assert.deepEqual((await send(a,{op:'find',tag:tagText(b.tag).toLowerCase()})).player,{name:'つばめ',tag:b.tag})
  assert.equal((await send(a,{op:'request',tag:b.tag,sender:c.tag})).http,400)
  assert.deepEqual(await list(b),[])
})

test('One request per pair, directional approvals, current name, no third-party access',async t=>{
  const {a,b,c,send,room,list}=await setup(t)
  const res=await Promise.all([1,2].map(()=>send(a,{op:'request',tag:tagText(b.tag)})))
  assert.deepEqual(res.map(x=>x.http).sort(),[200,409])
  const [entry]=await list(a)
  assert.deepEqual(entry,{id:entry.id,status:'outgoing',player:{name:'つばめ',tag:b.tag}})
  const id=entry.id
  assert.equal((await list(b))[0].status,'incoming')
  assert.deepEqual(await list(c),[])
  assert.equal((await send(b,{op:'request',tag:a.tag})).http,409)
  for(const [user,op] of [[a,'accept'],[a,'decline'],[b,'withdraw'],[c,'accept'],[c,'withdraw'],[c,'remove']])
    assert.equal((await send(user,{op,id})).http,409)
  assert.equal((await room(a,'invite',{kind:'chess',friendId:id})).http,403)
  assert.equal((await send(b,{op:'accept',id})).http,200)
  assert.equal((await send(b,{op:'rename',name:'うぐいす'},'player')).http,200)
  assert.equal((await list(a))[0].player.name,'うぐいす')
  assert.equal((await list(a))[0].status,'friend')
  assert.equal((await list(b))[0].status,'friend')
  assert.equal((await send(a,{op:'withdraw',id})).http,409)
  assert.equal((await send(c,{op:'remove',id})).http,409)
  assert.equal((await send(a,{op:'remove',id})).http,200)
  for(const actor of [a,b])assert.deepEqual(await list(actor),[])
})

test('Declining and withdrawing do not allow accepting a later request with an old ID',async t=>{
  const {a,b,send,list}=await setup(t)
  const request=async()=>{
    assert.equal((await send(a,{op:'request',tag:b.tag})).http,200)
    return (await list(b))[0].id
  }
  const id=await request()
  assert.equal((await send(b,{op:'decline',id})).http,200)
  const other=await request()
  assert.notEqual(id,other)
  assert.equal((await send(b,{op:'accept',id})).http,409)
  assert.equal((await send(a,{op:'withdraw',id:other})).http,200)
  assert.deepEqual(await list(b),[])
})

for(const [kind,size] of [...games.map(k=>[k,k==='go'?9:undefined]),['go',13],['go',19]]){
  test(kind+' '+(size??'')+' private room accepts only its invited friend without a code',async t=>{
    const {a,b,c,room,pair,list}=await setup(t)
    const friendId=await pair()
    const host=await room(a,'invite',{friendId,kind,size})
    assert.equal(host.http,200)
    assert.equal(host.paired,false)
    const id=host.invitation.id
    const code=host.code
    assert.equal(host.invitation.to.tag,b.tag)
    const invited=(await list(b))[0].invite
    assert.equal(invited.status,'received')
    assert.equal(invited.id,id)
    assert.equal(invited.kind,kind)
    assert.equal(invited.size,size)
    assert.ok(!('code' in invited))
    assert.equal((await list(a))[0].invite.status,'sent')
    assert.equal((await room(c,'invite',{friendId,kind})).http,403)
    assert.equal((await room(b,'invite',{friendId,kind})).http,409)
    for(const u of [b,c,null]){
      assert.equal((await room(u,'join',{code,...u?{}:{token:guestToken}})).http,403)
    }
    for(const u of [a,c,null]){
      assert.notEqual((await room(u,'acceptInvite',{inviteId:id,...u?{}:{token:guestToken}})).http,200)
    }
    assert.equal((await room(c,'declineInvite',{inviteId:id})).http,403)
    assert.equal((await room(a,'openInvite',{inviteId:id})).code,code)
    const joined=await room(b,'acceptInvite',{inviteId:id})
    assert.equal(joined.http,200)
    assert.equal(joined.opponent.tag,a.tag)
    assert.equal(joined.game.kind,kind)
    assert.equal(joined.game.go?.n,size)
    assert.equal(joined.side,1)
    assert.equal((await room(b,'acceptInvite',{inviteId:id})).side,1)
    assert.equal((await room(a,'read',{code})).opponent.tag,b.tag)
    assert.equal((await list(a))[0].invite.status,'playing')
    assert.equal((await room(a,'cancelInvite',{inviteId:id})).http,409)
    assert.equal((await room(b,'declineInvite',{inviteId:id})).http,409)
    assert.equal((await room(b,'resign',{code,version:joined.version})).game.outcome.winner,0)
    assert.equal((await list(a))[0].invite,undefined)
    assert.equal((await room(b,'invite',{kind,size,friendId})).http,200)
  })
}

test('Removal and refusal revoke only pending invitations, with no reuse of old IDs',async t=>{
  const {a,b,c,send,room,list,pair}=await setup(t)
  const friendId=await pair()
  const invite=()=>room(a,'invite',{friendId,kind:'go',size:13})
  const first=await invite()
  const inviteId=first.invitation.id
  assert.equal((await room(a,'declineInvite',{inviteId})).http,403)
  assert.equal((await room(b,'cancelInvite',{inviteId})).http,403)
  assert.equal((await room(b,'declineInvite',{inviteId})).closed,true)
  assert.equal((await room(a,'read',{code:first.code})).http,404)
  assert.equal((await list(a))[0].invite,undefined)
  const second=await invite()
  assert.equal((await room(b,'acceptInvite',{inviteId})).http,404)
  assert.equal((await room(a,'cancelInvite',{inviteId:second.invitation.id})).closed,true)
  const third=await invite()
  assert.equal((await send(c,{op:'remove',id:friendId})).http,409)
  assert.equal((await list(b))[0].invite.id,third.invitation.id)
  assert.equal((await send(a,{op:'remove',id:friendId})).http,200)
  assert.equal((await room(b,'acceptInvite',{inviteId:third.invitation.id})).http,404)
  assert.deepEqual(await list(b),[])
  assert.notEqual(await pair(),friendId)
  assert.equal((await invite()).http,403)
})

test('Concurrent challenges select one host and recipient, expired invites free the pair',async t=>{
  const {a,b,room,db,pair,list}=await setup(t)
  const friendId=await pair()
  const ask=u=>room(u,'invite',{friendId,kind:'shogi'})
  assert.deepEqual((await Promise.all([ask(a),ask(b)])).map(x=>x.http).sort(),[200,409])
  const {id:inviteId,status}= (await list(b))[0].invite
  const receiver=status==='received'?b:a
  await db.prepare('UPDATE rooms SET expires=1 WHERE invitation=?').bind(inviteId).run()
  assert.equal((await room(receiver,'acceptInvite',{inviteId})).http,404)
  assert.equal((await list(a))[0].invite,undefined)
  assert.equal((await ask(receiver)).http,200)
})

test('An unfinished match stays playable by the two participants after removal',async t=>{
  const {a,b,c,send,room,pair,list}=await setup(t)
  const friendId=await pair()
  const first=await room(a,'invite',{friendId,kind:'reversi'})
  const {code,version}=await room(b,'acceptInvite',{inviteId:first.invitation.id})
  assert.equal((await send(b,{op:'remove',id:friendId})).http,200)
  assert.deepEqual(await list(a),[])
  assert.equal((await room(c,'read',{code})).http,403)
  assert.equal((await room(a,'move',{code,version,action:{to:19}})).game.ply,1)
  assert.equal((await room(b,'read',{code})).game.ply,1)
})

test('An old result cannot start a parallel private match or bypass removal',async t=>{
  const {a,b,send,room,pair,list}=await setup(t)
  const friendId=await pair()
  const {code,invitation}=await room(a,'invite',{friendId,kind:'chess'})
  const joined=await room(b,'acceptInvite',{inviteId:invitation.id})
  const ended=await room(b,'resign',{code,version:joined.version})
  const voted=await room(a,'rematch',{code,version:ended.version})
  const vote=()=>room(b,'rematch',{code,version:voted.version})
  const pending=await room(b,'invite',{friendId,kind:'go',size:13})
  assert.equal((await vote()).error,'noRematch')
  assert.equal((await list(a))[0].invite.id,pending.invitation.id)
  await room(a,'declineInvite',{inviteId:pending.invitation.id})
  const next=await vote()
  assert.equal(next.round,2)
  assert.equal(next.side,0)
  assert.equal((await list(a))[0].invite.status,'playing')
  const result=await room(a,'resign',{code,version:next.version})
  await send(b,{op:'remove',id:friendId})
  assert.equal((await room(a,'rematch',{code,version:result.version})).error,'noRematch')
})

test('Lookup rate limit and body checks are scoped to the sender',async t=>{
  const {a,b,c,send,list}=await setup(t)
  for(let i=0;i<65;i++){
    const r=await send(a,{op:'find',tag:b.tag})
    if(r.http===429)break
    assert.ok(i<64)
  }
  assert.equal((await send(c,{op:'find',tag:b.tag})).http,200)
  assert.equal((await send(a,{op:'request',tag:' '.repeat(1200)+b.tag})).http,400)
  assert.deepEqual(await list(a),[])
})

test('エアホッケーのフレンド招待は通知から本人のみ番号なしで参加。辞退・取消し・中断後の再招待もできる',async t=>{
  const {a,b,c,room,pair,list,alerts}=await setup(t)
  const friendId=await pair()
  const invite=()=>room(a,'invite',{friendId,kind:'hockey',hk:1})
  const first=await invite()
  assert.equal(first.http,200)
  assert.deepEqual(alerts,[[b.tag,a.tag,{type:'invite',game:'hockey'}]])
  assert.equal((await list(b))[0].invite.kind,'hockey')
  assert.equal((await room(b,'declineInvite',{inviteId:first.invitation.id,hk:1})).closed,true)
  const second=await invite()
  assert.equal((await room(a,'cancelInvite',{inviteId:second.invitation.id,hk:1})).closed,true)
  const r=await invite()
  const inviteId=r.invitation.id
  assert.equal((await room(b,'acceptInvite',{inviteId})).error,'update')
  assert.equal((await room(c,'acceptInvite',{inviteId,hk:1})).http,403)
  for(const actor of [b,c,null]){
    const join=await room(actor,'join',{hk:1,code:r.code,...actor?{}:{token:guestToken}})
    assert.equal(join.http,403)
  }
  const seated=await room(b,'acceptInvite',{inviteId,hk:1})
  assert.equal(seated.table,r.table)
  assert.equal(seated.seat,1)
  assert.equal(seated.opponent.tag,a.tag)
  assert.equal((await room(a,'openInvite',{inviteId,hk:1})).opponent.tag,b.tag)
  assert.equal((await list(b))[0].invite.status,'playing')
  assert.equal((await invite()).error,'alreadyInvited')
  const closed=await room(b,'rink',{hk:1,code:r.code,table:r.table,move:{type:'quit',run:r.run,round:1}})
  assert.equal(closed.status,'closed')
  assert.equal(closed.finished,undefined)
  assert.equal((await list(a))[0].invite,undefined)
  assert.equal((await invite()).http,200)
})

test('ホッケーの再戦は別の招待やフレンド解除と重ねられない',async t=>{
  const {a,b,db,send,room,pair}=await setup(t)
  const friendId=await pair()
  const r=await room(a,'invite',{friendId,kind:'hockey',hk:1})
  assert.ok(r.invitation)
  await room(b,'acceptInvite',{hk:1,inviteId:r.invitation.id})
  const state=JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(r.code).first()).state)
  state.status='over'
  state.game.outcome={winner:0,reason:'5点先取'}
  state.finished={id:'a'.repeat(32),at:Date.now()}
  state.rink.phase='over'
  state.rink.score=[5,4]
  state.tape=recording({points:[0,1,0,1,0,1,0,1,0]}).tape
  await db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(state),r.code).run()
  for(const [who,op] of [[a,'openInvite'],[b,'acceptInvite']]){
    const light=await room(who,op,{inviteId:r.invitation.id,hk:1,summary:true})
    assert.equal(light.filmDeferred,true)
    assert.equal(light.film,undefined)
    assert.equal(light.finished.id,state.finished.id)
  }
  const again=who=>room(who,'rink',{hk:1,code:r.code,table:r.table,move:{round:r.round,run:r.run,type:'again'}})
  assert.deepEqual((await again(a)).votes,[0])
  const other=await room(a,'invite',{friendId,kind:'chess'})
  assert.equal((await again(b)).error,'noRematch')
  await room(a,'cancelInvite',{inviteId:other.invitation.id})
  await send(b,{op:'remove',id:friendId})
  assert.equal((await again(b)).error,'noRematch')
})

test('フレンド画面は招待元のゲームを保持し、ホームや通知では初期選択を残さない',()=>{
  const open=panel=>friendPanel({panel,selected:'go',goSize:13})
  for(const [name,kind,label] of [
    ['hk-friend','hockey','エアホッケー'],['pk-friend','poker','ポーカー'],['df-friend','daifugo','大富豪'],
    ['mj-friend','mahjong','麻雀'],['chooseFriend','go','囲碁 13路']
  ])assert.deepEqual(open(name),{open:true,kind,label})
  assert.equal(friendPanel({panel:'chooseFriend',selected:'chess',goSize:19}).label,'チェス')
  for(const name of ['friends','notifications'])assert.deepEqual(open(name),{open:true,kind:undefined,label:''})
  for(const name of [null,'hockey','pick','join'])assert.deepEqual(open(name),{open:false,kind:undefined,label:''})
})
