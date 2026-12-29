import {recording} from './hockey-film-fixture.mjs'
import {filmPrefix,parseFilm} from '../lib/hockey/archive.ts'
import {hockeySeat} from '../lib/hockey/seat.ts'
import {loadRoom} from '../lib/roomResume.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import {activeBook,openBook} from '../lib/player/book.ts'
import {hockeyPrefix} from '../lib/hockey/records.ts'

test('再戦時の席の保存失敗を通知し、得点や同じ試合を重複保存しない',t=>{
  openBook({tag:'0000000001',name:'テスト'},[])
  const book=activeBook()
  const real=book.write.bind(book)
  let results=0,failing=false
  t.mock.method(book,'write',(key,value)=>{
    if(key.startsWith(hockeyPrefix))results++
    if(failing&&key==='banbiyori-seat-v1')return false
    return real(key,value)
  })
  try{
    const seat=hockeySeat()
    const live={code:'123456',table:'c'.repeat(32),expires:Date.now()+60000,seat:1,
      round:1,paired:true,token:'',status:'standby',game:{kind:'hockey'},votes:[],hk:1}
    const end={finished:{id:'9'.repeat(32),at:2000},seat:1,rink:{score:[2,5]},game:{outcome:{winner:1}}}
    const film=recording({points:[0,0,1,1,1,1,1]}).data
    const over={...live,...end,film,status:'over',game:{...live.game,...end.game}}
    seat.receive(live)
    assert.equal(seat.state.roomFailed,false)
    assert.equal(loadRoom().resume.table,live.table)
    seat.receive(over)
    seat.receive(over)
    assert.equal(results,1)
    assert.equal(seat.state.saved,end.finished.id)
    const raw=book.read(filmPrefix+end.finished.id)
    assert.deepEqual(parseFilm(raw)?.frames.at(-1).score,[5,2])
    assert.equal(JSON.parse(raw).data,film)
    assert.equal(book.values(filmPrefix).length,1)
    assert.equal(loadRoom().resume,null)
    failing=true
    seat.vote(over)
    assert.equal(seat.state.roomFailed,true)
    failing=false
    seat.retry(over)
    assert.equal(seat.state.roomFailed,false)
    assert.equal(loadRoom().resume.table,live.table)
    assert.ok(!('token' in loadRoom().resume))
    // A rejected vote releases the seat. Losing the reply to a second vote
    // must leave only the member's room coordinates for a fresh connection.
    seat.forget(over)
    assert.equal(loadRoom().resume,null)
    seat.vote(over)
    assert.equal(loadRoom().resume.code,live.code)
    assert.equal(results,1)
    failing=true
    const next={...live,round:2}
    seat.receive(next)
    assert.equal(seat.state.roomFailed,true)
    assert.equal(seat.state.saved,undefined)
    seat.receive({...next,status:'playing'})
    assert.equal(seat.state.roomFailed,true)
    failing=false
    seat.retry(next)
    assert.equal(seat.state.roomFailed,false)
    assert.equal(loadRoom().resume.table,next.table)
    seat.receive({...next,status:'closed',game:{kind:'hockey',outcome:{winner:null}}})
    assert.equal(results,1)
    assert.equal(loadRoom().resume,null)
  }finally{book.close()}
})
