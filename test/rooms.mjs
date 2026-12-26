import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
const url=new URL('/api/room',process.argv[2]||'http://127.0.0.1:8820/')
const [host,a,b]=[1,2,3].map(()=>randomBytes(24).toString('hex'))
async function request(token,op,fields={}){
  const res=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,token,...fields})})
  const data=await res.json()
  assert(!JSON.stringify(data).includes(token))
  assert(!data.host&&!data.guest)
  return {...data,status:res.status}
}
const cancelled=await request(host,'create',{kind:'gomoku'})
assert.equal(cancelled.status,200)
assert.equal((await request(host,'cancel',{code:cancelled.code})).closed,true)
assert.equal((await request(a,'join',{code:cancelled.code})).error,'missing')
const {code,paired}=await request(host,'create',{kind:'reversi'})
assert.equal(paired,false)
assert.equal((await request(host,'move',{code,version:0,action:{to:19}})).error,'conflict')
const joins=await Promise.all([a,b].map(k=>request(k,'join',{code})))
assert.deepEqual(joins.map(j=>j.status).sort(),[200,409])
const guest=joins[0].status===200?a:b
const third=guest===a?b:a
assert.equal((await request(guest,'join',{code})).version,1)
assert.equal((await request(third,'read',{code})).error,'denied')
assert.equal((await request(guest,'move',{code,version:1,action:{to:19}})).error,'turn')
assert.equal((await request(host,'move',{code,version:1,action:{to:13}})).error,'illegal')
const moves=await Promise.all([19,26].map(to=>request(host,'move',{code,version:1,action:{to}})))
assert.deepEqual(moves.map(m=>m.status).sort(),[200,409])
assert.equal((await request(guest,'read',{code})).game.ply,1)
assert.equal((await request(host,'resign',{code,version:2})).game.outcome.winner,1)
console.log('room cancellation, concurrent join, seat recovery, turn, stale update and resignation PASS')

