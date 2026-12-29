import assert from 'node:assert/strict'
import test from 'node:test'
import {openBook,activeBook} from '../lib/player/book.ts'
import {loadRoom,rememberRoom,refreshTagSeat} from '../lib/roomResume.ts'
import {createMatch} from '../lib/tag/match.ts'
import {readTag} from '../lib/tag/records.ts'

const room={code:'345678',tg:1,table:'d'.repeat(32),game:{kind:'tag'},token:'',expires:Date.now()+60000}
const online={id:'c'.repeat(32),at:600,actor:'wolf',course:'woods',tags:4,won:true,players:3,level:'online',seconds:60}

test('会員が確定結果を受けたら、描画や後続の通信を待たずに本人の成績を保存してから席を消す',t=>{
  openBook({tag:'A000000002',name:'ひなた'},[])
  const b=activeBook()
  try{
    const match=createMatch({course:'woods',seconds:60},['rabbit','wolf','tanuki'],2)
    match.tick=match.limit
    match.runners[1].tags=online.tags
    const end={...room,match,seat:1,finished:{id:online.id,at:online.at},
      game:{kind:'tag',outcome:{reason:'時間切れ'}}}
    assert.ok(rememberRoom(room))
    const extended={...room,expires:room.expires+3600000}
    refreshTagSeat(extended)
    t.mock.method(Date,'now',()=>room.expires+1)
    assert.equal(loadRoom().resume?.expires,extended.expires)
    assert.ok(rememberRoom(end))
    assert.deepEqual(readTag('online'),[online])
    assert.equal(loadRoom().resume,null)
    assert.ok(rememberRoom(end))
    assert.equal(readTag('online').length,1)
    assert.ok(rememberRoom(extended))
    assert.equal(rememberRoom({...end,seat:2}),false)
    assert.equal(loadRoom().resume.table,room.table)
    assert.deepEqual(readTag('online'),[online])
  }finally{b.close()}
})
