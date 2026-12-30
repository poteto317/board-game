import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {playerApi} from '../lib/player/api.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {roomApi} from '../lib/rooms.ts'
import {playableCards} from '../lib/uno/game.ts'

const base='https://board.example',origin=base
const guestToken=()=>randomBytes(24).toString('hex')
async function fixture(t){
  const db=storage()
  t.after(()=>db.close())
  const makeActor=async(id,name)=>{
    const user={userId:'uno-room-'+id}
    const actor={...await actorFor(user),user}
    const req=new Request(base+'/api/player',{method:'POST',headers:{origin,'content-type':'application/json',[profileHeader]:actor.tag},body:JSON.stringify({op:'start',name})})
    assert.equal((await playerApi(req,db,user)).status,200)
    return actor
  }
  const send=async(actor,body,token,where='room')=>{
    const headers={origin,'content-type':'application/json'}
    if(actor)headers[profileHeader]=actor.tag
    const payload=actor?body:{...body,token}
    const req=new Request(base+'/api/'+where,{method:'POST',headers,body:JSON.stringify(payload)})
    const res=where==='friends'?await friendsApi(req,db,actor?.user):await roomApi(req,db,actor)
    return {status:res.status,data:await res.json()}
  }
  return {db,makeActor,send}
}

test('世代un!==1・卓ID・非参加者・手番外・旧版・不正入力を正しい優先順で拒否する',async t=>{
  const {send}=await fixture(t)
  const t1=guestToken(),t2=guestToken(),t3=guestToken()
  assert.equal((await send(null,{op:'create',kind:'uno',count:2,people:2},t1)).status,409)
  const created=await send(null,{op:'create',kind:'uno',un:1,count:2,people:2},t1)
  assert.equal(created.status,200)
  // CPU 0人でも options.level は既定 'normal' を保持
  assert.equal(created.data.options.level,'normal')
  const {code,table}=created.data
  const joined=await send(null,{op:'join',un:1,code},t2)
  assert.equal(joined.status,200)
  const v=joined.data.version
  // 第三者は不正な move を送っても 403 denied が先
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'bogus'}},t3)).status,403)
  // 卓ID違いは 409 conflict
  assert.equal((await send(null,{op:'move',un:1,code,table:'f'.repeat(32),version:v,move:{key:'bogus'}},t2)).status,409)
  // 手番外(席1)は不正 move でも 403 turn
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'bogus'}},t2)).status,403)
  // 古い版は 409 conflict
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v-1,move:{key:'draw'}},t1)).status,409)
  // 正しい席・版で不正入力は 400
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'bogus'}},t1)).status,400)
  // L-8500: スナップショットに非公開情報（deck・hands・他席pendingDraw・進行中standings）が含まれない
  const rawJson=JSON.stringify(joined.data)
  assert.equal('deck' in joined.data,false)
  assert.equal('hands' in joined.data,false)
  assert.equal(joined.data.view.standings,null)
  assert.deepEqual(joined.data.view.scores,[0,0])
  assert.ok(!rawJson.includes('"deck":'))
  assert.ok(!rawJson.includes('"hands":'))
  // 席0の手札から合法手を選んで1手進める
  const hostView=(await send(null,{op:'read',un:1,code,table},t1)).data.view
  const canPlay=playableCards(hostView)
  const move=canPlay.length?{key:'play',card:canPlay[0],...(canPlay[0]>=100?{color:'red'}:{})}:{key:'draw'}
  const moved=await send(null,{op:'move',un:1,code,table,version:v,move},t1)
  assert.equal(moved.status,200)
  assert.equal(moved.data.view.ply,1)
  // 投了（2人卓）: score=0、resigned に席1、再戦不可
  const resigned=await send(null,{op:'resign',un:1,code,table,version:moved.data.version},t2)
  assert.equal(resigned.status,200)
  assert.equal(resigned.data.game.outcome,true)
  assert.equal(resigned.data.record.quit,true)
  assert.equal(resigned.data.record.place,null)
  assert.equal(resigned.data.record.score,0)
  assert.equal(resigned.data.record.result,'loss')
  const hostRead=await send(null,{op:'read',un:1,code,table},t1)
  assert.equal(hostRead.data.record.result,'win')
  assert.equal(hostRead.data.record.score,0)
  assert.equal((await send(null,{op:'next',un:1,code,table,version:resigned.data.version},t1)).status,400)
})

test('3人フレンド招待（CPU強さ指定・番号参加拒否・CPU tick・途中投了record・人間0人abandoned）',async t=>{
  const {db,makeActor,send}=await fixture(t)
  const a=await makeActor('a','あおい')
  const b=await makeActor('b','みどり')
  const c=await makeActor('c','きいろ')
  await send(a,{op:'request',tag:b.tag},null,'friends')
  const list=await send(b,{op:'list'},null,'friends')
  const friendId=list.data.contacts[0].id
  await send(b,{op:'accept',id:friendId},null,'friends')
  const inv=await send(a,{op:'invite',un:1,friendId,kind:'uno',count:3,people:2,level:'hard'})
  assert.equal(inv.status,200)
  assert.equal(inv.data.options.level,'hard')
  const {code,table,invitation}=inv.data
  // 招待制の席に第三者が番号で参加できない
  assert.equal((await send(c,{op:'join',un:1,code})).status,403)
  assert.equal((await send(null,{op:'join',un:1,code},guestToken())).status,403)
  // 旧版の招待応答は 409 update
  assert.equal((await send(b,{op:'acceptInvite',inviteId:invitation.id})).status,409)
  const acc=await send(b,{op:'acceptInvite',un:1,inviteId:invitation.id})
  assert.equal(acc.status,200)
  assert.equal(acc.data.paired,true)
  assert.equal(acc.data.names.length,3)
  // CPU 手番にして op:'tick' を実行し、非公開情報を含まず進行することを検証
  const crow=await db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
  const cstate=JSON.parse(crow.state)
  cstate.match.turn=2
  await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(cstate),code).run()
  const readyTick=await send(a,{op:'read',un:1,code,table})
  assert.equal(readyTick.data.tick,true)
  const ticked=await send(a,{op:'tick',un:1,code,table,version:readyTick.data.version})
  assert.equal(ticked.status,200)
  assert.equal(ticked.data.view.ply,cstate.match.ply+1)
  assert.equal(ticked.data.view.pendingDraw,null)
  assert.equal('deck' in ticked.data,false)
  assert.equal('hands' in ticked.data,false)
  // 席0が途中投了 -> 席0には quit:true の record が即生成、試合は継続
  const r0=await send(a,{op:'resign',un:1,code,table,version:ticked.data.version})
  assert.equal(r0.status,200)
  assert.equal(r0.data.game.outcome,undefined)
  assert.equal(r0.data.record.quit,true)
  assert.equal(r0.data.record.place,null)
  // 席1も投了 -> 残りCPU1人だけだが人間0人のため abandoned で即終了
  const r1=await send(b,{op:'resign',un:1,code,table,version:r0.data.version})
  assert.equal(r1.status,200)
  assert.equal(r1.data.game.outcome,true)
  assert.equal(r1.data.view.abandoned,true)
  assert.equal(r1.data.view.winner,null)
  assert.equal(r1.data.tick,false)
})

test('全人間合意の再戦で先手が交代し、未参加の待機室は閉鎖できる',async t=>{
  const {db,send}=await fixture(t)
  const t1=guestToken(),t2=guestToken()
  const c0=await send(null,{op:'create',kind:'uno',un:1,count:2,people:2},t1)
  assert.equal((await send(null,{op:'cancel',un:1,code:c0.data.code,table:c0.data.table,version:c0.data.version},t1)).data.closed,true)
  const created=await send(null,{op:'create',kind:'uno',un:1,count:2,people:2},t1)
  const {code,table}=created.data
  await send(null,{op:'join',un:1,code},t2)
  // 勝敗を直接確定させたDB状態を作って再戦合意をテスト
  const row=await db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
  const state=JSON.parse(row.state)
  state.match.order=[0,1];state.match.winner=0;state.match.winScore=5
  state.game.outcome=true;state.finished=Date.now()
  await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(state),code).run()
  const v1=row.revision+1
  const vote1=await send(null,{op:'next',un:1,code,table,version:v1},t1)
  assert.equal(vote1.status,200)
  assert.deepEqual(vote1.data.votes,[0])
  const vote2=await send(null,{op:'next',un:1,code,table,version:vote1.data.version},t2)
  assert.equal(vote2.status,200)
  assert.equal(vote2.data.round,2)
  assert.equal(vote2.data.view.turn,1)
  assert.equal(vote2.data.game.outcome,undefined)
})

test('入力境界（level:null・配列JSON・invite人数違反・move制約・join満員・cancel・resign・tick・他席pendingDraw秘匿）',async t=>{
  const {db,makeActor,send}=await fixture(t)
  const t1=guestToken(),t2=guestToken(),t3=guestToken()
  // 配列 / プリミティブ JSON は 400
  for(const raw of ['[]','1','true','"x"']){
    const req=new Request(base+'/api/room',{method:'POST',headers:{origin,'content-type':'application/json'},body:raw})
    assert.equal((await roomApi(req,db,null)).status,400)
  }
  // level: null は 400
  assert.equal((await send(null,{op:'create',kind:'uno',un:1,count:2,people:2,level:null},t1)).status,400)
  // フレンド招待で people:3 は 400
  const a=await makeActor('x','あか'),b=await makeActor('y','あお')
  await send(a,{op:'request',tag:b.tag},null,'friends')
  const fid=(await send(b,{op:'list'},null,'friends')).data.contacts[0].id
  await send(b,{op:'accept',id:fid},null,'friends')
  assert.equal((await send(a,{op:'invite',un:1,friendId:fid,kind:'uno',count:3,people:3})).status,400)
  // 満員 join / 既参加者の冪等 join / 参加後 cancel 拒否 / 非ホスト cancel 拒否
  const c=await send(null,{op:'create',kind:'uno',un:1,count:2,people:2},t1)
  const {code,table}=c.data
  assert.equal((await send(null,{op:'cancel',un:1,code,table,version:c.data.version},t2)).status,403)
  const j=await send(null,{op:'join',un:1,code},t2)
  assert.equal(j.status,200)
  assert.equal((await send(null,{op:'join',un:1,code},t2)).status,200)
  assert.equal((await send(null,{op:'join',un:1,code},t3)).status,409)
  assert.equal((await send(null,{op:'cancel',un:1,code,table,version:j.data.version},t1)).status,400)
  // move 制約: color 付き色札・色なし wild・余剰プロパティ
  const row=await db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(code).first()
  const st=JSON.parse(row.state)
  st.match.hands[0]=[0,100] // red 0, wild
  st.match.topCard=1;st.match.activeColor='red';st.match.turn=0;st.match.pendingDraw=2
  await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(st),code).run()
  const v=row.revision+1
  // 他席の pendingDraw は HTTP 応答でも null で秘匿される
  assert.equal((await send(null,{op:'read',un:1,code,table},t2)).data.view.pendingDraw,null)
  assert.equal((await send(null,{op:'read',un:1,code,table},t1)).data.view.pendingDraw,2)
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'play',card:0,color:'red'}},t1)).status,400)
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'play',card:100}},t1)).status,400)
  assert.equal((await send(null,{op:'move',un:1,code,table,version:v,move:{key:'pass',extra:1}},t1)).status,400)
  // 人間手番の tick は無効 (400)、resign 後は二重 resign / move / next 拒否
  assert.equal((await send(null,{op:'tick',un:1,code,table,version:v},t1)).status,400)
  const r=await send(null,{op:'resign',un:1,code,table,version:v},t1)
  assert.equal(r.status,200)
  assert.equal((await send(null,{op:'resign',un:1,code,table,version:r.data.version},t1)).status,400)
  assert.equal((await send(null,{op:'resign',un:1,code,table,version:r.data.version},t2)).status,400)
  assert.equal((await send(null,{op:'resign',un:1,code,table,version:v,},t1)).status,409)
  assert.equal((await send(null,{op:'resign',un:1,code,table:'e'.repeat(32),version:r.data.version},t1)).status,409)
  assert.equal((await send(null,{op:'next',un:1,code,table,version:r.data.version},t3)).status,403)
  // フレンド招待: accept -> フレンド解除 -> 終局 -> next が 409 noRematch
  const inv=await send(a,{op:'invite',un:1,friendId:fid,kind:'uno',count:2,people:2})
  const acc=await send(b,{op:'acceptInvite',un:1,inviteId:inv.data.invitation.id})
  assert.equal(acc.status,200)
  await db.prepare('DELETE FROM friendships WHERE id=(SELECT friendship FROM rooms WHERE code=?)').bind(inv.data.code).run()
  const frow=await db.prepare('SELECT state,revision FROM rooms WHERE code=?').bind(inv.data.code).first()
  const fst=JSON.parse(frow.state)
  fst.match.order=[0,1];fst.match.winner=0;fst.match.winScore=1;fst.game.outcome=true;fst.finished=Date.now()
  await db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(fst),inv.data.code).run()
  const rej=await send(a,{op:'next',un:1,code:inv.data.code,table:inv.data.table,version:frow.revision+1})
  assert.equal(rej.status,409)
  assert.equal(rej.data.error,'noRematch')
})
