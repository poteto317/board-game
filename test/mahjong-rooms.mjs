import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {validEntry} from '../lib/player/records.ts'
import {playerApi} from '../lib/player/api.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {clearRoom,loadRoom,roomData,rememberRoom} from '../lib/roomResume.ts'
import {roomApi} from '../lib/rooms.ts'
import {validMahjongRecord} from '../lib/mahjong/validation.ts'
import {actors} from '../lib/mahjong/actions.ts'
import {view} from '../lib/mahjong/view.ts'

function setup(t){
  const db=storage(),alerts=[]
  t.after(()=>db.close())
  const origin='https://board.example'
  const send=async(who,op,fields={},route='room')=>{
    const guest=typeof who==='number'
    const token=guest?String(who+1).repeat(48):undefined
    const headers={origin,'content-type':'application/json'}
    if(!guest)headers[profileHeader]=who.tag
    const req=new Request(origin+'/api/'+route,{method:'POST',headers,body:JSON.stringify(route==='room'?{op,edition:2,mj:1,token,...fields}:{op,...fields})})
    const response=route==='player'?await playerApi(req,db,who.user):
      route==='friends'?await friendsApi(req,db,who.user):await roomApi(req,db,guest?null:who,(...args)=>alerts.push(args))
    const raw=await response.text()
    if(guest)assert.ok(!raw.includes(token))
    else assert.ok(!raw.includes(who.owner))
    assert.match(response.headers.get('cache-control'),/no-store/)
    return {...JSON.parse(raw),http:response.status}
  }
  const stored=async code=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
  return {db,alerts,send,stored}
}
function safe(reply,seat){
  assert.equal(reply.seat,seat)
  assert.equal(reply.game.kind,'mahjong')
  const raw=JSON.stringify(reply)
  for(const k of ['wall','cursor','steps','answers','participants','host','guest','record','logs','match','token','ura','pending'])
    assert.ok(!raw.includes('"'+k+'":'),k)
  if(reply.view){
    assert.equal(reply.view.seat,seat)
    assert.ok(reply.view.own.tiles.length>0)
    assert.ok(reply.view.hands.every(h=>!h.tiles&&!h.draw&&!h.blocked))
    assert.deepEqual(reply.view.shown,undefined)
  }
}
const cmd=r=>({code:r.code,version:r.version,table:r.table})

test('4人部屋に順番に着席し本人の手牌だけを返す。旧版・部外者・期限切れを拒否',async t=>{
  const {db,send,stored}=setup(t)
  const host=await send(0,'create',{kind:'mahjong',people:4,format:'east'})
  assert.equal(host.http,200)
  safe(host,0)
  const {code}=host
  assert.equal((await send(4,'join',{code,mj:undefined})).error,'update')
  assert.equal((await send(4,'read',{code})).error,'denied')
  for(let s=1;s<4;s++){
    const r=await send(s,'join',{code})
    safe(r,s)
    assert.equal(r.paired,s===3)
    assert.equal(r.names.length,s+1)
    if(s!==3)assert.equal(r.view,undefined)
  }
  assert.equal((await send(5,'join',{code})).error,'full')
  const state=await stored(code)
  for(let s=0;s<4;s++){
    const seen=await send(s,'join',{code})
    safe(seen,s)
    const resume={game:{kind:'mahjong'},code,expires:seen.expires,table:seen.table}
    const member=value=>validEntry({key:'banbiyori-seat-v1',value:JSON.stringify(value),revision:1})
    const live={...seen,token:'secret',record:{private:true}}
    assert.deepEqual(roomData(live,true),resume)
    assert.deepEqual(roomData(live,false),{...resume,token:'secret'})
    assert.ok(member(resume))
    assert.ok(!member({...resume,token:'secret'}))
    assert.ok(!member({...resume,view:seen.view}))
    assert.ok(!member({...resume,record:{}}))
    assert.ok(!member({...resume,table:null}))
    assert.deepEqual(seen.view.own.tiles,state.match.round.hands[s].tiles)
    assert.deepEqual((await send(s,'read',{code,table:host.table})).view,seen.view)
    const oldTable=seen.table==='a'.repeat(32)?'b'.repeat(32):'a'.repeat(32)
    assert.equal((await send(s,'move',{...cmd(seen),table:oldTable,key:'tsumo'})).error,'conflict')
    assert.equal((await send(s,'read',{code,table:oldTable})).error,'missing')
  }
  const current=await send(0,'read',{code})
  const key=current.view.options.find(o=>o.type==='discard').key
  assert.equal((await send(1,'move',{...cmd(current),key})).http,403)
  assert.equal((await send(0,'move',{...cmd(current),key:'resign'})).http,400)
  const next=await send(0,'move',{...cmd(current),key})
  safe(next,0)
  assert.equal(next.version,current.version+1)
  assert.equal((await send(0,'move',{...cmd(current),key})).error,'conflict')
  await db.prepare('UPDATE rooms SET expires=0 WHERE code=?').bind(code).run()
  assert.equal((await send(0,'read',{code})).error,'missing')
})

test('同時入室の競合、重複投了・終局ID、全員の再戦と部屋識別子',async t=>{
  const {send}=setup(t)
  const host=await send(0,'create',{kind:'mahjong',people:2})
  assert.equal(host.http,200)
  const {code}=host
  const joined=await Promise.all([1,2].map(s=>send(s,'join',{code})))
  assert.equal(joined.filter(x=>x.http===200).length,1)
  const guest=joined[0].http===200?1:2
  const current=await send(0,'read',{code})
  assert.equal(current.names.length,4)
  const end=await send(guest,'resign',cmd(current))
  assert.ok(validMahjongRecord(end.record))
  assert.equal(end.record.quit,1)
  assert.equal(end.record.seat,1)
  const home=await send(0,'read',{code})
  assert.equal(home.record.id,end.record.id)
  assert.equal(home.record.seat,0)
  assert.equal((await send(guest,'resign',cmd(current))).http,409)
  const first=await send(0,'rematch',cmd(home))
  assert.ok(first.record)
  const second=await send(guest,'rematch',cmd(first))
  safe(second,1)
  assert.equal(second.round,2)
  assert.equal(second.table,host.table)
  assert.equal((await send(0,'resign',cmd(home))).error,'conflict')
})

test('フレンド限定では招待・通知・本人認可・再接続・関係削除を従来通り確認',async t=>{
  const {alerts,send}=setup(t)
  const [a,b,c]=await Promise.all([1,2,3].map(async n=>{
    const user={userId:'mj-'+n}
    const actor={user,...await actorFor(user)}
    assert.equal((await send(actor,'start',{name:'雀士'+n},'player')).http,200)
    return actor
  }))
  const list=async who=>(await send(who,'list',{},'friends')).contacts
  await send(a,'request',{tag:b.tag},'friends')
  const id=(await list(b))[0].id
  await send(b,'accept',{id},'friends')
  const h=await send(a,'invite',{kind:'mahjong',friendId:id})
  assert.equal(h.http,200)
  assert.equal(alerts[0][2].game,'mahjong')
  const inviteId=h.invitation.id
  assert.equal((await list(b))[0].invite.kind,'mahjong')
  assert.equal((await send(5,'join',{code:h.code})).http,403)
  assert.equal((await send(b,'join',{code:h.code})).http,403)
  assert.equal((await send(c,'acceptInvite',{inviteId})).http,403)
  assert.equal((await send(b,'acceptInvite',{inviteId,mj:undefined})).error,'update')
  const joined=await send(b,'acceptInvite',{inviteId})
  safe(joined,1)
  safe(await send(a,'openInvite',{inviteId}),0)
  assert.equal((await list(b))[0].invite.status,'playing')
  const end=await send(b,'resign',cmd(joined))
  await send(b,'remove',{id},'friends')
  assert.equal((await send(a,'rematch',cmd(end))).error,'noRematch')
})

test('人間2人＋CPUで東風の一局を打ち、進行中の牌譜は配らず両者が同意して次局へ',async t=>{
  const {send,stored}=setup(t)
  const h=await send(0,'create',{kind:'mahjong',people:2,format:'east'})
  assert.equal(h.http,200)
  let last=await send(1,'join',{code:h.code})
  for(let i=0;i<300&&!last.view.result;i++){
    const state=await stored(h.code)
    const r=state.match.round
    const seat=actors(r).find(s=>s<2)
    if(seat===undefined){
      last=await send(0,'tick',cmd(last))
    }else{
      const v=view(r,seat)
      const key=(v.options.find(o=>['ron','tsumo','pass'].includes(o.type))??v.options.find(o=>o.type==='discard')).key
      last=await send(seat,'move',{...cmd(last),key})
    }
    assert.equal(last.http,200)
    if(!last.view.result)safe(last,last.seat)
  }
  assert.ok(last.view.result)
  if(!last.record){
    assert.ok(!JSON.stringify(last).includes('"wall"'))
    const vote=await send(0,'next',cmd(last))
    assert.ok(vote.view.result)
    const second=await send(1,'next',cmd(vote))
    assert.equal(second.view.result,undefined)
    safe(second,1)
  }
})

test('期限切れの卓と招待の削除は、同じ番号の別卓や別の招待を巻き込まない',()=>{
  const now={code:'123456',game:{kind:'mahjong'},table:'a'.repeat(32),token:'ticket',expires:Date.now()+86400000}
  rememberRoom(now)
  clearRoom({...now,table:'b'.repeat(32)})
  assert.deepEqual(loadRoom().resume,now)
  clearRoom({code:now.code,token:now.token})
  assert.deepEqual(loadRoom().resume,now)
  clearRoom({...now,code:'123455'})
  assert.deepEqual(loadRoom().resume,now)
  clearRoom(now)
  assert.equal(loadRoom().resume,null)
  const member={code:now.code,table:now.table,game:now.game,expires:now.expires,inviteId:'new'}
  openBook({name:'あお',tag:'0123456789'},[{key:'banbiyori-seat-v1',value:JSON.stringify(member),revision:1}])
  activeBook().flush=async()=>{}
  clearRoom({inviteId:'old'})
  assert.deepEqual(loadRoom().resume,member)
  clearRoom({inviteId:'new'})
  assert.equal(loadRoom().resume,null)
})
