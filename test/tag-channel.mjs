import assert from 'node:assert/strict'
import test from 'node:test'
import {channel} from '../app/tag/channel.ts'
import {RoomError} from '../app/roomClient.ts'
import {createMatch,step} from '../lib/tag/match.ts'
import {stand} from '../lib/tag/motion.ts'
import {presentation} from '../app/tag/presentation.ts'

const options={course:'coast',seconds:30}
function snapshot(){
  return {tg:1,code:'213468',token:'guest',table:'c'.repeat(32),generation:'e'.repeat(32),
    ack:0,version:0,seat:1,game:{kind:'tag'},round:1,options,roster:[{name:'A'},{name:'B'}]}
}
const east={x:1,y:0,dash:true}
test('交代から0.8秒後のオンライン予測でも残りの足止め中は動かない',()=>{
  const match=createMatch(options,['fox','wolf'],0)
  match.tick=0
  const [a,b]=match.runners
  Object.assign(b,{x:a.x,y:a.y})
  step(match,[])
  for(let i=0;i<24;i++)step(match,[])
  const p=presentation({...snapshot(),match},1000)
  const shown=p.frame(east,.14,1140)
  assert.equal(shown.runners[1].x,b.x)
  assert.equal(shown.runners[1].freeze,2)
  assert.equal(b.freeze,6)
})

const fail=()=>{throw new RoomError('network','通信切断')}

test('1要求ずつ送り、取得中の設定操作も重複しない。入力の応答喪失は読み直して次の連番にする',async()=>{
  const initial=snapshot()
  let remote={...initial},busy=0,max=0,dropped=false
  const sent=[]
  const transmit=async(op,token,fields)=>{
    max=Math.max(++busy,max)
    await new Promise(r=>setTimeout(r,4))
    busy--
    assert.equal(token,'guest')
    assert.equal(fields.table,initial.table)
    if(op==='tag'){
      const move=fields.move
      if(move.type==='take')remote.generation=move.key
      if(move.type==='ready')remote.ready=move.ready
      if(move.type==='run'){
        assert.equal(fields.generation,remote.generation)
        remote.ack=move.seq
        remote.inputActive=!!(move.x||move.y)
        sent.push(move.seq)
        if(!dropped){dropped=true;fail()}
      }
      remote.version++
    }
    return structuredClone(remote)
  }
  const c=channel(initial,transmit,()=>true)
  await c.enter()
  await Promise.all([c.watch(),c.issue({type:'ready',ready:true})])
  assert.equal(remote.ready,true)
  remote.match=createMatch(options,['wolf','rabbit'],1)
  await c.watch()
  await c.control(east)
  await c.control(stand)
  assert.deepEqual(sent,[1,2])
  assert.equal(max,1)
  assert.equal(c.latest().ack,2)
})

test('入室応答が落ちても同じ操作権で復帰。次の所有者の入力世代を採用しない',async()=>{
  const initial=snapshot()
  let remote={...initial}
  const c=channel(initial,async(op,token,fields)=>{
    if(op==='tag'){
      remote={...remote,generation:fields.move.key,version:1}
      fail()
    }
    return {...remote}
  },()=>true)
  await c.enter()
  const owned=c.latest()
  assert.notEqual(owned.generation,initial.generation)
  assert.equal(owned.generation,remote.generation)
  remote.generation='a'.repeat(32)
  await assert.rejects(c.watch(),e=>e.code==='replaced')
  assert.equal(c.latest().generation,owned.generation)
})

test('部屋番号の再利用、試合開始後の別席、ページ離脱後の遅延応答を拒否',async()=>{
  for(const mismatch of ['table','seat','lifetime']){
    const initial={...snapshot(),match:createMatch(options,['fox','rabbit'],0)}
    let valid=true
    const c=channel(initial,async(op,token,{move})=>{
      if(mismatch==='lifetime')valid=false
      return {...initial,generation:move.key,...mismatch==='table'?{table:'d'.repeat(32)}:mismatch==='seat'?{seat:0}:{}}
    },()=>valid)
    await assert.rejects(c.enter())
    assert.equal(c.latest().generation,initial.generation)
  }
})

test('表示用の予測ではサーバーの状態や鬼、勝敗、罠を確定しない',()=>{
  const m=createMatch(options,['cheetah','tanuki'],0)
  m.tick=0
  const v={...snapshot(),match:m}
  const before=structuredClone(v)
  const p=presentation(v,1100)
  const predicted=p.frame({x:-1,y:0,dash:true},.12,1220)
  assert.ok(predicted.runners[1].x<m.runners[1].x)
  assert.deepEqual(v,before)
  m.tick=m.limit-1
  p.receive({...v,version:3},1300)
  assert.ok(p.frame(east,.2,1500).tick<m.limit)
  assert.equal(p.finish(),undefined)
})

test('試合終了後の復帰で受信済みの結果に再度の通信を要求しない',async()=>{
  const match=createMatch(options,['fox','wolf'],1)
  match.tick=match.limit
  const initial={...snapshot(),match,finished:{id:'f'.repeat(32),at:5000}}
  let calls=0
  const c=channel(initial,async()=>{calls++;fail()},()=>true)
  assert.equal(await c.enter(),initial)
  assert.equal(calls,0)
})

test('停止の書き込み失敗後、確定した移動状態から次の入力を決め、停止後は読むだけ',async()=>{
  const initial={...snapshot(),match:createMatch(options,['fox','wolf'],1),inputActive:false}
  let state=initial,drop=true
  const ops=[]
  const c=channel(initial,async(op,token,{move})=>{
    if(op==='read'){ops.push('read');return state}
    if(move.type==='take')return state={...state,generation:move.key}
    ops.push([move.seq,move.x])
    if(!move.x&&drop){drop=false;fail()}
    return state={...state,version:state.version+1,ack:move.seq,inputActive:!!(move.x||move.y)}
  },()=>true)
  await c.enter()
  await c.control(east)
  await c.control(stand)
  await c.control(stand)
  await c.control(stand)
  assert.deepEqual(ops,[[1,1],[2,0],'read',[2,0],'read'])
  assert.equal(c.latest().inputActive,false)
})

test('待機室の招待取消には現在の卓と操作権を付ける',async()=>{
  const first={...snapshot(),seat:0}
  let state=first,sent
  const c=channel(first,async(op,_,fields)=>{
    if(op==='tag')state={...state,generation:fields.move.key,version:1}
    if(op==='cancelInvite'){sent=fields;return {closed:true}}
    return state
  },()=>true)
  await c.enter()
  await c.issue({type:'cancel',inviteId:'first'})
  assert.equal(sent.inviteId,'first')
  assert.equal(sent.generation,state.generation)
  assert.equal(sent.table,state.table)
  assert.equal(sent.code,state.code)
})
