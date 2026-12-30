import test from 'node:test'
import assert from 'node:assert/strict'
import {channel} from '../app/speed/channel.ts'
import {RoomError} from '../app/roomClient.ts'
import {openBook,activeBook} from '../lib/player/book.ts'

const initial={code:'723456',table:'d'.repeat(32),generation:'a'.repeat(32),sp:1,round:1,version:2,seat:0,now:300}
const move={type:'ready',round:initial.round,generation:initial.generation}
function scene(){
  const sent=[],seen=[],errors=[]
  const send=async m=>new Promise((resolve,reject)=>sent.push({m,reject,ok:(patch={})=>resolve({...initial,...patch})}))
  const c=channel(initial,send,{show:s=>seen.push(s),error:(e,dead)=>errors.push({code:e.code,dead})})
  return {c,sent,seen,errors}
}

test('読み取りを待たず送信し、古い読み取りが後から届いても巻き戻さない',async()=>{
  const {c,sent,seen}=scene()
  const reading=c.poll(),writing=c.act(move)
  await c.act(move)
  assert.equal(sent.length,2)
  sent[1].ok({version:3})
  await writing
  sent[0].ok()
  await reading
  assert.deepEqual(seen.map(s=>s.version),[3])
  const before=c.poll()
  sent.at(-1).ok({round:2,version:6})
  await before
  await c.act(move)
  assert.equal(sent.length,3)
  const poll=c.poll()
  sent.at(-1).ok({round:1,version:4})
  await poll
  assert.deepEqual(seen.map(s=>s.round),[1,2])
})

test('通信が切れた操作は自動で再送しない。再読取で操作結果を確認する',async()=>{
  const {c,sent,seen,errors}=scene()
  const sending=c.act(move)
  sent[0].reject(new RoomError('network','通信失敗'))
  await sending
  assert.equal(errors[0].code,'network')
  await c.act(move)
  assert.equal(sent.length,1)
  const retry=c.poll()
  sent.at(-1).ok({version:3})
  await retry
  assert.equal(sent[1].m,undefined)
  assert.equal(seen[0].version,3)
  c.close()
  await c.poll()
  assert.equal(sent.length,2)
})

test('卓・席・操作世代が異なる応答からは復帰しない。退室後の応答も無効',async()=>{
  for(const diff of [{table:'e'.repeat(32)},{code:'888888'},{seat:1},{generation:'b'.repeat(32)}]){
    const {c,sent,seen,errors}=scene()
    const action=c.poll()
    sent[0].ok({...diff,version:3})
    await action
    assert.equal(errors[0].dead,true)
    assert.equal(seen.length,0)
    await c.poll()
    assert.equal(sent.length,1)
  }
  const {c,sent,seen}=scene(),late=c.act(move)
  c.close()
  sent[0].ok({version:4})
  await late
  assert.equal(seen.length,0)
})

test('再入場時は自分が要求したキーだけ受け入れる。前世代の操作は送信しない',async()=>{
  const {c,sent,seen}=scene()
  const key='b'.repeat(32),take=c.act({...move,type:'take',key})
  sent[0].ok({version:3,generation:key})
  await take
  assert.equal(seen[0].generation,key)
  await c.act(move)
  assert.equal(sent.length,1)
})

test('ゲストの通信中に会員へ切り替わった場合、旧応答を取り込まない',async()=>{
  const {c,sent,seen}=scene(),late=c.poll()
  openBook({tag:'A000000001',name:'テスト'},[])
  try{
    sent[0].ok({version:9})
    await late
    await c.poll()
    assert.equal(seen.length,0)
    assert.equal(sent.length,1)
  }finally{activeBook().close()}
})
