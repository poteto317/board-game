import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {validEntry} from '../lib/player/records.ts'
import {playerApi} from '../lib/player/api.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {openBook,activeBook} from '../lib/player/book.ts'
import {roomData} from '../lib/roomResume.ts'
import {roomApi} from '../lib/rooms.ts'
import {decide} from '../lib/daifugo/cpu.ts'
import {presets,ids,toggle} from '../lib/daifugo/rules.ts'
import {settingsKey,resultPrefix,readRules,saveRules,recordResult,readResults} from '../lib/daifugo/records.ts'

function setup(t){
  const db=storage(),alerts=[]
  t.after(()=>db.close())
  const origin='https://board.example'
  const send=async(who,op,fields={},route='room')=>{
    const guest=typeof who==='number'
    const token=guest?String(who+1).repeat(48):undefined
    const headers={origin,'content-type':'application/json'}
    if(!guest)headers[profileHeader]=who.tag
    const req=new Request(origin+'/api/'+route,{method:'POST',headers,body:JSON.stringify(route==='room'?{op,edition:2,mj:1,df:1,token,...fields}:{op,...fields})})
    const response=route==='player'?await playerApi(req,db,who.user):
      route==='friends'?await friendsApi(req,db,who.user):await roomApi(req,db,guest?null:who,(...args)=>alerts.push(args))
    const raw=await response.text()
    if(guest)assert.ok(!raw.includes(token))
    else assert.ok(!raw.includes(who.owner))
    assert.match(response.headers.get('cache-control'),/no-store/)
    return {status:response.status,body:JSON.parse(raw)}
  }
  const stored=async code=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
  return {db,alerts,send,stored}
}

const opts={kind:'daifugo',count:4,people:2,level:'normal',rules:['cut']}
const cmd=r=>({code:r.code,version:r.version,table:r.table})
const assertPrivate=(snap,who)=>{
  assert.equal(snap.seat,who)
  assert.equal(snap.game.kind,'daifugo')
  const raw=JSON.stringify(snap)
  for(const key of ['host','guest','participants','hidden','queue','hands','flow','trades','used','discard','token','match','hostPlayer'])
    assert.ok(!raw.includes('"'+key+'":'),key)
  if(snap.view){
    assert.equal(snap.view.seat,who)
    assert.equal(snap.view.counts[who],snap.view.hand.length)
    if(who!==snap.view.turn)assert.ok(!snap.view.ask)
  }
}
const maxRules=ids.reduce((r,key)=>toggle(r,key,true),[])
test('参加と世代・認可・最大設定と人数・待ち席と取消',async t=>{
  const {send,stored}=setup(t)
  const host=await send(1,'create',opts)
  assert.equal(host.status,200)
  const {code}=host.body
  assert.equal((await send(2,'join',{code})).body.view.hand.length,13)
  const large=await send(0,'create',{...opts,count:6,people:6,level:'hard',rules:maxRules})
  assert.equal(large.status,200)
  const fields={code:large.body.code}
  assert.equal((await send(1,'join',{...fields,df:undefined})).body.error,'update')
  assert.equal((await send(2,'read',fields)).status,403)
  for(let seat=1;seat<6;seat++){
    const next=(await send(seat,'join',fields)).body
    assertPrivate(next,seat)
    assert.deepEqual(next.options.rules,maxRules)
    assert.equal(next.paired,seat===5)
    if(seat!==5)assert.ok(!next.view)
    else assert.deepEqual(next.view.hand,(await stored(fields.code)).match.hands[seat])
  }
  assert.equal((await send(6,'join',fields)).body.error,'full')
  assert.equal((await send(1,'read',{...fields,table:'changed'})).body.error,'missing')
  const c=(await send(0,'create',opts)).body
  assert.equal((await send(2,'cancel',cmd(c))).status,403)
  assert.equal((await send(0,'cancel',cmd(c))).body.closed,true)
  assert.equal((await send(0,'read',{code:c.code})).status,404)
  for(const change of [{people:1},{people:2.4},{people:5},{count:7},{level:'hi'},{df:0},{rules:['wild']},{rules:['cut','cut']},{rules:['xxx']},{rules:null},{rules:['x'.repeat(2100)]}])
    assert.notEqual((await send(0,'create',{...opts,...change})).status,200,JSON.stringify(change))
})
test('同時入室・不正な操作・同じ手の再送を制限',async t=>{
  const {send}=setup(t)
  const {code}=(await send(0,'create',{...opts,people:3,count:3})).body
  const joined=await Promise.all([send(1,'join',{code}),send(2,'join',{code})])
  for(const [i,reply] of joined.entries())if(reply.status!==200)assert.equal((await send(i+1,'join',{code})).status,200)
  const rooms=await Promise.all([0,1,2].map(async who=>(await send(who,'read',{code})).body))
  const who=rooms.findIndex(r=>r.seat===r.view.turn)
  const other=(who+1)%3,r=rooms[who],fields=cmd(r)
  const move=decide(r.view,'normal').move
  assert.equal((await send(other,'move',{...fields,move})).status,403)
  assert.equal((await send(other,'resign',fields)).status,403)
  assert.equal((await send(who,'move',{...fields,move,table:'stale'})).status,409)
  for(const bad of [null,{}, {key:'resign'},{key:'group:93:93'},{key:'pass'},{...move,target:3}]){
    assert.equal((await send(who,'move',{...fields,move:bad})).status,400)
  }
  assert.deepEqual((await Promise.all([0,1].map(()=>send(who,'move',{...fields,move})))).map(r=>r.status).sort(),[200,409])
  assert.equal((await send(who,'read',{code})).body.version,r.version+1)
})
async function playRoom(send,quit=false){
  const h=await send(0,'create',{...opts,rules:presets.party})
  const {code}=h.body
  let r=(await send(1,'join',{code})).body,leaver
  for(let i=0;!r.game.outcome&&i<450;i++){
    const who=r.tick?(leaver===0?1:0):r.view.turn
    const current=(await send(who,'read',{code})).body
    assertPrivate(current,who)
    const resign=quit&&leaver===undefined&&!current.tick
    const op=resign?'resign':current.tick?'tick':'move'
    const reply=await send(who,op,{...cmd(current),...op==='move'?{move:decide(current.view,'normal').move}:{}})
    assert.equal(reply.status,200,JSON.stringify(reply.body))
    r=reply.body
    if(resign){
      leaver=who
      assert.equal(r.record.place,null)
      assert.ok(r.record.quit)
    }
  }
  assert.ok(r.game.outcome&&r.view.order.length===4)
  return {r,leaver}
}
test('人間2人とCPUで終局。全員同意まで次局に進まず、前局の階級・設定を維持',async t=>{
  const {send}=setup(t)
  const {r}=await playRoom(send)
  const a=(await send(0,'read',{code:r.code})).body
  assert.equal(a.record.place,r.view.order.indexOf(0)+1)
  assert.equal(a.record.id,r.record.id)
  assert.equal(validEntry({key:resultPrefix+a.record.id,value:JSON.stringify(a.record),revision:0}),true)
  const waiting=(await send(0,'next',cmd(r))).body
  assert.ok(waiting.game.outcome)
  assert.deepEqual(waiting.votes,[0])
  const twice=(await send(0,'next',cmd(waiting))).body
  const again=(await send(1,'next',cmd(twice))).body
  assert.equal(again.round,2)
  assert.deepEqual(again.view.previous,r.view.order)
  assert.deepEqual(again.options.rules,presets.party)
  assert.ok(!again.record&&!again.game.outcome)
})
test('投了後も残りの人間とCPUで遊べる。投了側の敗戦は1件だけ、次局なし',async t=>{
  const {send}=setup(t)
  const {r,leaver}=await playRoom(send,true)
  assert.ok(r.view.resigned.includes(leaver))
  assert.equal((await send(1-leaver,'next',cmd(r))).status,400)
  const left=(await send(leaver,'read',{code:r.code})).body
  assert.ok(left.record.quit)
  assert.equal(left.record.id,r.record.id)
  assert.equal(left.record.place,null)
  assert.ok(!r.record.quit)
})
test('フレンド限定では招待・通知・本人認可・再接続・成績保護を従来通り確認',async t=>{
  const {alerts,send}=setup(t)
  const [a,b,c]=await Promise.all([1,2,3].map(async n=>{
    const user={userId:'df-'+n}
    const actor={user,...await actorFor(user)}
    assert.equal((await send(actor,'start',{name:'プレイヤー'+n},'player')).status,200)
    return actor
  }))
  const list=async who=>(await send(who,'list',{},'friends')).body.contacts
  await send(a,'request',{tag:b.tag},'friends')
  const id=(await list(b))[0].id
  await send(b,'accept',{id},'friends')
  const h=await send(a,'invite',{...opts,friendId:id})
  assert.equal(h.status,200)
  assert.equal(alerts[0][2].game,'daifugo')
  const inviteId=h.body.invitation.id
  assert.equal((await list(b))[0].invite.kind,'daifugo')
  assert.equal((await send(5,'join',{code:h.body.code})).status,403)
  assert.equal((await send(b,'join',{code:h.body.code})).status,403)
  assert.equal((await send(c,'acceptInvite',{inviteId})).status,403)
  assert.equal((await send(b,'acceptInvite',{inviteId,df:undefined})).body.error,'update')
  const joined=await send(b,'acceptInvite',{inviteId})
  assertPrivate(joined.body,1)
  assertPrivate((await send(a,'openInvite',{inviteId})).body,0)
  assert.equal((await list(b))[0].invite.status,'playing')
  const seat=roomData(joined.body,true)
  const valid=value=>validEntry({key:'banbiyori-seat-v1',value:JSON.stringify(value),revision:0})
  assert.ok(valid(seat))
  assert.ok(!valid({...seat,token:'bad'})&&!valid({...seat,table:'1'}))
  assert.ok(!valid({...seat,game:{kind:'daifugo',hand:[3]}}))
})
test('会員だけ設定と結果を保存。識別子・順位・モード・設定を検査し、同じ結果を重複計上しない',()=>{
  const result={id:'a'.repeat(32),at:Date.now(),mode:'cpu',count:4,level:'normal',rules:['cut'],place:2,quit:false}
  const valid=(data,revision=0)=>validEntry({key:resultPrefix+result.id,value:JSON.stringify(data),revision})
  assert.ok(valid({...result,at:8640000000000000}))
  assert.ok(!valid({...result,at:8640000000000001}))
  assert.equal(valid(result),true)
  assert.equal(valid(result,1),false)
  for(const bad of [{id:'0'.repeat(32)},{place:0},{place:5},{place:null},{level:'weak'},{mode:'shared'},{quit:true,place:1},{rules:['oops']},{hand:[2]},{table:'private'}])
    assert.equal(valid({...result,...bad}),false,JSON.stringify(bad))
  assert.ok(validEntry({key:'banbiyori-tutorial-v1-daifugo',value:'["df-one"]',revision:1}))
  assert.ok(validEntry({key:settingsKey,value:JSON.stringify(maxRules),revision:1}))
  assert.ok(!validEntry({key:settingsKey,value:'["cut","cut"]',revision:1}))
  assert.equal(activeBook(),undefined)
  saveRules(['cut'])
  recordResult(result)
  assert.deepEqual(readResults(),[])
  assert.deepEqual(readRules(),presets.party)
  openBook({tag:'0000000001',name:'一郎'},[])
  assert.ok(saveRules(presets.standard))
  assert.deepEqual(readRules(),presets.standard)
  assert.ok(recordResult(result))
  assert.ok(recordResult(result))
  assert.deepEqual(readResults(),[result])
  activeBook().close()
  assert.equal(recordResult(result),false)
  assert.deepEqual(readResults(),[])
})

test('同じ卓の同じ結果で他席の票だけが増えたときに限り、再戦への同意を再送できる',async()=>{
  const {canRenewVote}=await import('../lib/daifugo/vote.ts')
  const before={seat:0,code:'123456',table:'a',round:2,version:90,record:{id:'x'},
    options:{people:4},votes:[2]}
  const after={...before,votes:[2,1],version:91}
  assert.ok(canRenewVote(before,after))
  assert.ok(canRenewVote(before,{...after,votes:[2,1,3],version:92}))
  for(const change of [{table:'b'},{round:3},{seat:1},{code:'654321'},{version:89},
    {record:{id:'y'}},{record:undefined},{votes:[2,0]},{votes:[2]},{votes:[1,3]},{votes:[2,2]}]){
    assert.equal(canRenewVote(before,{...after,...change}),false)
  }
})

test('同名の相手やCPUを区別できる席番号が全端末と指名先で一致する',async()=>{
  const {createDaifugo,joinDaifugo,daifugoSnapshot}=await import('../lib/daifugo/room.ts')
  const name='すもももももももものうち'
  const room=createDaifugo({...opts,people:3,rules:['doom']},'a',{name})
  const get=id=>daifugoSnapshot({code:'123456',revision:1},room,id)
  joinDaifugo(room,'b',{name},1)
  assert.deepEqual(get('a').names,['1番 '+name,'2番 '+name])
  joinDaifugo(room,'c',{name:'CPU 1'},2)
  const {board,play}=await import('./daifugo-fixture.mjs')
  room.match=play(board(['doom'],[[4,5,6,7,0],[12],[24],[36]]),[4,5,6,7])
  const first=get('a')
  assert.deepEqual(first.names,get('b').names)
  assert.deepEqual(first.names,get('c').names)
  assert.deepEqual(first.view.ask.targets.map(i=>first.names[i]),['2番 '+name,'3番 CPU 1','4番 CPU 1'])
  assert.equal(room.participants[0].name,name)
})
