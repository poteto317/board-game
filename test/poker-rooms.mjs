import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {validEntry} from '../lib/player/records.ts'
import {playerApi} from '../lib/player/api.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomData} from '../lib/roomResume.ts'
import {roomApi} from '../lib/rooms.ts'
import {decide} from '../lib/poker/cpu.ts'
import {resultPrefix,replayPrefix} from '../lib/poker/records.ts'
import {replay} from '../lib/poker/replay.ts'

function setup(t){
  const db=storage(),alerts=[]
  t.after(()=>db.close())
  const origin='https://board.example'
  const send=async(who,op,fields={},route='room')=>{
    const guest=typeof who==='number'
    const token=guest?String(who+1).repeat(48):undefined
    const headers={origin,'content-type':'application/json'}
    if(!guest)headers[profileHeader]=who.tag
    const req=new Request(origin+'/api/'+route,{method:'POST',headers,body:JSON.stringify(route==='room'?{op,edition:2,mj:1,df:1,pk:1,token,...fields}:{op,...fields})})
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

const opts={kind:'poker',count:4,people:2,level:'normal',variant:'holdem'}
const cmd=r=>({code:r.code,version:r.version,table:r.table})
const assertPrivate=(snap,who)=>{
  assert.equal(snap.seat,who)
  assert.equal(snap.game.kind,'poker')
  const raw=JSON.stringify(snap)
  for(const key of ['host','guest','participants','hidden','deck','hands','queue','startDeck','discard','token','match','hostPlayer','beforeDraw'])
    assert.ok(!raw.includes('"'+key+'":'),key)
  if(snap.view){
    assert.equal(snap.view.seat,who)
    const {folded,hand,shown,result,variant}=snap.view
    assert.equal(hand.length,folded[who]?0:variant==='draw'?5:2)
    if(!result?.showdown)assert.ok(shown.every(h=>!h))
    else shown.forEach((h,i)=>assert.equal(!!h,!folded[i]))
  }
}
test('参加と世代・認可・人数・待ち席と取消',async t=>{
  const {send,stored}=setup(t)
  const host=await send(1,'create',opts)
  assert.equal(host.status,200)
  const {code}=host.body
  assert.equal((await send(2,'join',{code})).body.view.hand.length,2)
  const large=await send(0,'create',{...opts,count:6,people:6,level:'hard',variant:'draw'})
  assert.equal(large.status,200)
  const fields={code:large.body.code}
  assert.equal((await send(1,'join',{...fields,pk:undefined})).body.error,'update')
  assert.equal((await send(2,'read',fields)).status,403)
  for(let seat=1;seat<6;seat++){
    const next=(await send(seat,'join',fields)).body
    assertPrivate(next,seat)
    assert.deepEqual(next.options.variant,'draw')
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
  for(const change of [{people:1},{people:2.4},{people:5},{count:7},{level:'hi'},{pk:0},{variant:'wrong'},{variant:null},{variant:'x'.repeat(2100)}])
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
  assert.equal((await send(who,'move',{...fields,move,table:'stale'})).status,409)
  for(const bad of [null,{}, {key:'resign'},{key:'raise',to:1},{key:'raise',to:2000},{key:'draw',cards:[]},{...move,target:3}]){
    assert.equal((await send(who,'move',{...fields,move:bad})).status,400)
  }
  assert.deepEqual((await Promise.all([0,1].map(()=>send(who,'move',{...fields,move})))).map(r=>r.status).sort(),[200,409])
  assert.equal((await send(who,'read',{code})).body.version,r.version+1)
})
test('フレンド限定では招待・通知・本人認可・再接続・成績保護を従来通り確認',async t=>{
  const {alerts,send}=setup(t)
  const [a,b,c]=await Promise.all([1,2,3].map(async n=>{
    const user={userId:'pk-'+n}
    const actor={user,...await actorFor(user)}
    assert.equal((await send(actor,'start',{name:'プレイヤー'+n},'player')).status,200)
    return actor
  }))
  const list=async who=>(await send(who,'list',{},'friends')).body.contacts
  await send(a,'request',{tag:b.tag},'friends')
  const id=(await list(b))[0].id
  await send(b,'accept',{id},'friends')
  const declined=await send(a,'invite',{...opts,count:2,friendId:id})
  assert.equal((await send(b,'declineInvite',{inviteId:declined.body.invitation.id})).body.closed,true)
  assert.equal((await send(b,'acceptInvite',{inviteId:declined.body.invitation.id})).body.error,'inviteGone')
  const h=await send(a,'invite',{...opts,count:2,friendId:id})
  assert.equal(h.status,200)
  assert.equal(alerts[0][2].game,'poker')
  const inviteId=h.body.invitation.id
  assert.equal((await list(b))[0].invite.kind,'poker')
  assert.equal((await send(5,'join',{code:h.body.code})).status,403)
  assert.equal((await send(b,'join',{code:h.body.code})).status,403)
  assert.equal((await send(c,'acceptInvite',{inviteId})).status,403)
  assert.equal((await send(b,'acceptInvite',{inviteId,pk:undefined})).body.error,'update')
  const joined=await send(b,'acceptInvite',{inviteId})
  assertPrivate(joined.body,1)
  assertPrivate((await send(a,'openInvite',{inviteId})).body,0)
  assert.equal((await list(b))[0].invite.status,'playing')
  const seat=roomData(joined.body,true)
  const valid=value=>validEntry({key:'banbiyori-seat-v1',value:JSON.stringify(value),revision:0})
  assert.ok(valid(seat))
  assert.ok(!valid({...seat,token:'bad'})&&!valid({...seat,table:'1'}))
  assert.ok(!valid({...seat,game:{kind:'poker',hand:[3]}}))
  const playing=joined.body
  const folded=(await send(playing.view.turn?b:a,'move',{...cmd(playing),move:{key:'fold'}})).body
  assert.equal(folded.view.result.showdown,false)
  assert.ok(!folded.view.shown.some(Boolean))
  assert.ok(folded.replay.shown.every(h=>h===null))
  for(const [i,member] of [a,b].entries()){
    const finish=(await send(member,'read',cmd(folded))).body
    assertPrivate(finish,i)
    assert.equal(finish.replay.seat,i)
    assert.ok(finish.replay.shown.every(h=>h===null))
    assert.deepEqual(replay(finish.replay,finish.record).frames.at(-1).result,finish.view.result)
  }
  assert.equal((await send(a,'remove',{id},'friends')).status,200)
  assert.equal((await send(a,'next',cmd(folded))).body.error,'noRematch')
})
test('同じ卓の同じ結果で他席の票だけが増えたときに限り、再戦への同意を再送できる',async()=>{
  const {canRenewVote}=await import('../lib/tableVote.ts')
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


test('両方式・2〜6人、実物の配札との照合・CPU更新・精算・全員投票と再戦',async t=>{
  const {send,stored}=setup(t)
  for(const variant of ['holdem','draw'])for(let count=2;count<=6;count++){
    const people=count>3?3:2
    const response=await send(0,'create',{...opts,variant,count,people})
    assert.equal(response.status,200)
    let r=response.body
    assert.ok(r.table)
    assert.equal(r.view,undefined)
    const code=r.code
    for(let i=1;i<people;i++)r=(await send(i,'join',{code})).body
    const read=async i=>(await send(i,'read',{code,table:r.table})).body
    let steps=0
    while(!r.game.outcome){
      assert.ok(++steps<160)
      const who=r.tick?0:r.view.turn
      const current=await read(who)
      const raw=(await stored(code)).match
      assertPrivate(current,who)
      if(!raw.folded[who])assert.deepEqual(current.view.hand,raw.hands[who])
      const fields=cmd(current)
      if(!current.tick){
        assert.equal((await send(who,'tick',fields)).status,400)
        if(current.view.stage==='draw'){
          assert.equal((await send(who,'move',{...fields,move:{key:'draw',cards:[raw.hands[(who+1)%people][0]]}})).status,400)
          fields.move={key:'draw',cards:current.view.hand.slice(0,2)}
        }else fields.move={key:current.view.street[who]===current.view.price?'check':'call'}
      }
      const next=await send(who,r.tick?'tick':'move',fields)
      assert.equal(next.status,200,JSON.stringify(next.body))
      assert.equal(next.body.version,current.version+1)
      r=next.body
    }
    const done=r
    for(let i=0;i<people;i++){
      const prior=await read(i)
      assertPrivate(prior,i)
      assert.equal(prior.replay,undefined)
      assert.equal(prior.record.id,r.record.id)
      assert.equal(prior.record.bots,count-people)
      assert.equal(prior.record.delta,prior.view.result.delta[i])
      assert.ok(validEntry({key:resultPrefix+prior.record.id,value:JSON.stringify(prior.record),revision:0}))
      if(i===1)assert.equal((await send(i,'next',cmd(done))).status,409)
      const next=(await send(i,'next',cmd(prior))).body
      if(i<people-1){
        assert.equal(next.round,1)
        assert.deepEqual((await send(i,'next',cmd(next))).body.votes,next.votes)
      }else{
        assert.equal(next.round,2)
        assert.equal(next.view.dealer,(done.view.dealer+1)%count)
        assert.deepEqual(next.view.start,done.view.stack.includes(0)?Array(count).fill(1000):done.view.stack)
        assert.ok(!next.record)
        assert.equal(next.view.variant,variant)
        assert.deepEqual(next.votes,[])
      }
      r=next
    }
    assert.equal((await send(0,'next',cmd(done))).status,409)
  }
})

test('同じ名前の参加者、CPUと同じ名前の人も席番号で区別',async()=>{
  const {createPoker,joinPoker,pokerSnapshot}=await import('../lib/poker/room.ts')
  const name='CPU 1'
  const room=createPoker(opts,'a',{name})
  joinPoker(room,'b',{name},1)
  const names=['1番 CPU 1','2番 CPU 1','3番 CPU 1','4番 CPU 2']
  for(const who of ['a','b'])assert.deepEqual(pokerSnapshot({code:'123456',revision:1},room,who).names,names)
})
test('部屋期限と旧クライアント。ゲーム選択から教材と復帰へ',async t=>{
  const {send,db}=setup(t)
  const {code}=(await send(0,'create',opts)).body
  const joined=(await send(1,'join',{code})).body
  assert.equal((await send(0,'read',{...cmd(joined),pk:0})).body.error,'update')
  await db.prepare('UPDATE rooms SET expires=0 WHERE code=?').bind(code).run()
  assert.equal((await send(0,'read',cmd(joined))).body.error,'missing')
  const {allCourses}=await import('../lib/tutorial/courses.ts')
  const {completeLesson,readDone}=await import('../lib/tutorial/storage.ts')
  const {lessons}=await import('../lib/poker/lessons.ts')
  assert.equal(allCourses.poker,lessons)
  assert.deepEqual(readDone('poker'),[])
  const done=completeLesson('poker',[],lessons[0].id)
  assert.deepEqual(done.after,[lessons[0].id])
  assert.deepEqual(readDone('poker'),[])
})

test('途中を受信し損ねた本人にも終局時にだけ再生手順を返す。ゲストと第三者に返さない',async t=>{
  const {send,stored}=setup(t)
  const [a,b,c]=await Promise.all(['a','b','c'].map(async code=>{
    const user={userId:'history-'+code}
    const actor={user,...await actorFor(user)}
    assert.equal((await send(actor,'start',{name:'本人'+code},'player')).status,200)
    return actor
  }))
  for(const variant of ['draw','holdem']){
    const members=variant==='draw'?[a,b]:[a,1]
    const h=(await send(a,'create',{...opts,count:2,variant})).body
    assert.equal(h.replay,undefined)
    let s=(await send(members[1],'join',{code:h.code})).body
    const original=(await stored(h.code)).match.hands
    while(!s.game.outcome){
      assert.equal(s.replay,undefined)
      const {turn,stage,price,street}=s.view
      const move=stage==='draw'?{key:'draw',cards:original[turn].slice(0,3)}:
        {key:price===street[turn]?'check':'call'}
      const res=await send(members[turn],'move',{...cmd(s),move})
      assert.equal(res.status,200)
      s=res.body
    }
    const outsider=await send(c,'read',cmd(s))
    assert.equal(outsider.status,403)
    assert.equal(outsider.body.replay,undefined)
    const read=async member=>(await send(member,'read',cmd(s))).body
    const both=await Promise.all(members.map(read))
    for(const [i,packet] of both.entries()){
      assertPrivate(packet,i)
      if(typeof members[i]==='number'){
        assert.equal(packet.replay,undefined)
        continue
      }
      const {replay:tape,record,view}=packet
      assert.deepEqual(tape.hand,original[i])
      assert.equal(tape.seat,i)
      assert.equal(tape.moves.length,view.log.length-2)
      assert.equal(tape.shown[i],null)
      assert.deepEqual(tape.shown[1-i],view.shown[1-i])
      assert.deepEqual(tape.after,variant==='draw'?view.hand:undefined)
      assert.ok(!JSON.stringify(tape).includes('本人'))
      assert.deepEqual(replay(tape,record).frames.at(-1).result,view.result)
      const entry=(key,data)=>({key:key+record.id,value:JSON.stringify(data),revision:0})
      const save=entries=>send(members[i],'save',{entries},'player')
      const summary=entry(resultPrefix,record),steps=entry(replayPrefix,tape)
      assert.equal((await save([summary])).status,200)
      assert.equal((await save([summary,steps])).status,200)
      assert.equal((await save([steps])).status,200)
      assert.equal((await save([entry(replayPrefix,{...tape,hands:original})])).status,400)
      const rows=(await send(members[i],'load',{},'player')).body.entries.filter(e=>e.key.endsWith(record.id))
      assert.equal(rows.length,2)
      assert.equal(rows.find(e=>e.key===steps.key).value,steps.value)
    }
    assert.ok(!(await send(c,'load',{},'player')).body.entries.length)
    s=(await send(a,'next',cmd(s))).body
    assert.deepEqual(s.replay,both[0].replay)
    assert.deepEqual((await read(a)).replay,both[0].replay)
    assert.equal((await send(members[1],'next',cmd(s))).body.replay,undefined)
  }
})
