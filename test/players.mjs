import test from 'node:test'
import assert from 'node:assert/strict'
import {timeline} from '../lib/hockey/timeline.ts'
import {recording} from './hockey-film-fixture.mjs'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader,nameFor} from '../lib/player/identity.ts'
import {chatGPTSignInPath,chatGPTSignOutPath} from '../lib/player/paths.ts'
import {roomApi} from '../lib/rooms.ts'
import {packGame,unpackGame} from '../lib/player/suspended.ts'
import {games,initial} from '../lib/game.ts'
import {start,localTurn,takeBack,practice} from '../lib/local.ts'
import {validEntry} from '../lib/player/records.ts'
import {onlineResult} from '../lib/results.ts'

const base='https://board.example'
const user=n=>({userId:'fixture-user-'+n,email:'private'+n+'@example.test',fullName:'Private Name '+n})
const [a,b,c]=[user(1),user(2),user(3)]
const tag=async u=>(await actorFor(u))?.tag

function fixture(t){
  const db=storage()
  t.after(()=>db.close())
  async function send(u,body,options={}){
    const room=options.room
    const headers={origin:base,'content-type':'application/json'}
    if(body&&u)headers[profileHeader]=await tag(u)
    Object.assign(headers,options.headers)
    const req=new Request(base+'/api/'+(room?'room':'player'),{headers,method:body?'POST':'GET',body:JSON.stringify(body)})
    const res=room?await roomApi(req,db,await actorFor(u)):await playerApi(req,db,u)
    assert.match(res.headers.get('Cache-Control'),/no-store/)
    const raw=await res.text()
    assert.doesNotMatch(raw,/private\d@|Private Name|fixture-user-|member:|"owner":/)
    return {...JSON.parse(raw),status:res.status}
  }
  const start=u=>send(u,{op:'start',name:'つばめ'})
  const load=(u,after)=>send(u,{op:'load',after})
  const save=(u,...entries)=>send(u,{op:'save',entries})
  const room=(u,op,fields={},headers)=>send(u,{op,edition:2,...fields},{room:true,headers})
  return {send,start,load,save,room,db}
}
test('Rejected saves finish the request body without using its data or changing any record',async t=>{
  const db=storage()
  t.after(()=>db.close())
  for(const [who,origin,marker,status] of [[null,base,'',401],[a,'https://elsewhere.example',await tag(a),403],[a,base,await tag(b),403]]){
    const request=new Request(base+'/api/player',{method:'POST',
      headers:{origin,'Content-Type':'application/json',[profileHeader]:marker},
      body:'{"op":"start","name":"ひばり"}'})
    const res=await playerApi(request,db,who)
    assert.equal(res.status,status)
    assert.equal(request.bodyUsed,true)
  }
  assert.equal((await db.prepare('SELECT count(*) AS n FROM players').first()).n,0)
})

test('Nickname normalization, Japanese and disallowed labels',()=>{
  assert.equal(nameFor('　 はな２号 '),'はな2号')
  for(const n of ['','','CPU','Ｇｕｅｓｔ','あなた','ゲ ス ト','a@b','A#12','a/b','A\u202EB','<b>','1'.repeat(13),42])assert.equal(nameFor(n),'')
})
test('Gateway navigation is same-origin and cannot return into authentication routes',()=>{
  for(const s of ['//other.example','https://other.example','/callback','/signin-with-chatgpt','/signout-with-chatgpt','/\\other.example']){
    assert.equal(chatGPTSignInPath(s),'/signin-with-chatgpt?return_to=%2F')
  }
  assert.equal(chatGPTSignOutPath('/'),'/signout-with-chatgpt?return_to=%2F')
  assert.match(chatGPTSignInPath('/?room=123456&account=1'),/room%3D123456%26account%3D1/)
})
test('Guest has no private data access. The signed-in ID and matching browser context are both required',async t=>{
  const {send,start,save,load}=fixture(t)
  assert.equal((await send(null)).status,401)
  assert.equal((await send(null,{op:'start',name:'anna'})).status,401)
  assert.equal((await send(null,{op:'load'},{headers:{[profileHeader]:await tag(a)}})).status,401)
  assert.equal((await save(null)).status,401)
  assert.equal((await send(a)).profile,null)
  assert.equal((await load(a)).status,403)
  assert.equal((await send(a,{op:'start',name:'CPU'})).status,400)
  assert.equal((await send(a,{op:'start',name:'空'},{headers:{origin:'https://other.example'}})).status,403)
  assert.equal((await send(a,{op:'start',name:'空'},{headers:{'sec-fetch-site':'cross-site'}})).status,403)
  assert.equal((await start(a)).status,200)
  assert.equal((await start(a)).status,409)
  const aa=(await send(a)).profile
  const bb=(await start(b)).profile
  assert.equal(aa.name,bb.name)
  assert.notEqual(aa.tag,bb.tag)
  assert.equal((await send(b,{op:'rename',name:'別人'},{headers:{[profileHeader]:aa.tag}})).status,403)
  assert.equal((await send(a,{op:'rename',owner:b.userId,name:'別人'})).status,400)
  assert.deepEqual((await send(a,{op:'rename',name:'まめ'})).profile,{...aa,name:'まめ'})
  assert.deepEqual((await send(b)).profile,bb)
})
const setting=(level='normal',revision=0)=>({key:'banbiyori-settings-v1-chess',value:JSON.stringify({level,human:1}),revision})
test('Same key has independent values per owner, retries are safe, stale saves cannot overwrite',async t=>{
  const {start,save,load,send}=fixture(t)
  await start(a);await start(b)
  assert.equal((await save(a,setting())).status,200)
  assert.deepEqual((await load(b)).entries,[])
  assert.equal((await save(b,setting('hard'))).status,200)
  assert.equal((await save(a,setting())).status,200)
  assert.equal((await save(a,setting('easy',1))).status,200)
  assert.equal((await save(a,setting('normal',1))).status,409)
  assert.equal((await save(a,{key:'banbiyori-audio',value:'on',revision:0})).status,400)
  assert.equal((await save(a,{key:'seat-123456',value:'1',revision:0})).status,400)
  assert.equal((await send(b,{op:'save',entries:[setting('hard',2)]},{headers:{[profileHeader]:await tag(a)}})).status,403)
  assert.deepEqual((await load(a)).entries,[setting('easy',2)])
  assert.deepEqual((await load(b)).entries,[setting('hard',1)])
  const game={key:'banbiyori-cpu-v1-chess',value:packGame(startGame()),revision:0}
  assert.equal((await save(a,game)).status,200)
  assert.equal((await save(a,{...game,value:null,revision:1})).status,200)
  assert.equal((await save(a,game)).status,409)
})
function startGame(){return start('chess',undefined,{level:'normal',human:0})}
test('Pages of history can only be read by their owner',async t=>{
  const {start,load,save}=fixture(t)
  await start(a);await start(b)
  const rows=Array.from({length:74},(_,i)=>({key:'banbiyori-drill-seat-v1-'+String(i).padStart(32,'0'),value:'1',revision:0}))
  for(let i=0;i<rows.length;i+=10)assert.equal((await save(a,...rows.slice(i,i+10))).status,200)
  const first=await load(a)
  assert.ok(first.next)
  assert.deepEqual((await load(b,first.next)).entries,[])
  const second=await load(a,first.next)
  assert.equal(second.next,null)
  assert.deepEqual([...first.entries,...second.entries],rows.map(row=>({...row,revision:1})))
})
const guest='a'.repeat(48)
for(const kind of games){
  test(kind+' signed seat belongs to its account and cannot be taken by another person',async t=>{
    const {start,room}=fixture(t)
    const p=(await start(a)).profile
    const q=(await start(b)).profile
    await start(c)
    const created=await room(a,'create',{kind})
    assert.equal(created.status,200)
    const code=created.code
    assert.equal((await room(null,'cancel',{code,token:guest})).status,403)
    assert.equal((await room(b,'read',{code})).status,403)
    assert.equal((await room(null,'read',{code},{[profileHeader]:p.tag})).status,401)
    assert.equal((await room(b,'join',{code},{[profileHeader]:p.tag})).status,403)
    const joined=await room(b,'join',{code,profile:p})
    assert.deepEqual(joined.opponent,p)
    assert.deepEqual((await room(a,'join',{code})).opponent,q)
    assert.equal((await room(c,'join',{code})).status,409)
    assert.equal((await room(c,'resign',{code,version:1})).status,403)
    assert.equal((await room(a,'read',{code,token:guest})).status,400)
    const done=await room(b,'resign',{code,version:1})
    assert.equal(done.game.outcome.winner,0)
    assert.deepEqual(onlineResult(done).opponent,p)
    assert.deepEqual(onlineResult(await room(a,'read',{code})).opponent,q)
    assert.equal((await room(a,'rematch',{code,version:2})).status,200)
    const swapped=await room(b,'rematch',{code,version:3})
    assert.equal(swapped.side,0)
    assert.deepEqual(swapped.opponent,p)
  })
}
test('Guests still play with signed owners. A guest cannot choose a profile by sending a name',async t=>{
  const {start,room}=fixture(t)
  const card=(await start(a)).profile
  const {code}=await room(a,'create',{kind:'chess'})
  const join=await room(null,'join',{code,token:guest,profile:card})
  assert.deepEqual(join.opponent,card)
  assert.equal((await room(a,'read',{code})).opponent,undefined)
  assert.equal((await room(null,'read',{token:guest,code})).side,1)
  const second=await room(null,'create',{kind:'shogi',token:guest})
  await room(a,'join',{code:second.code})
  assert.deepEqual((await room(null,'read',{token:guest,code:second.code})).opponent,card)
})
const opening={reversi:{to:19},gomoku:{to:99},go:{to:20},shogi:{from:56,to:47},chess:{from:52,to:36}}
for(const kind of games){
  test(kind+' account suspension recreates positions, practice, and undo without uploading snapshots',()=>{
    const cpu={level:'easy',human:0}
    for(const mode of ['cpu','shared','practice']){
      const game=mode==='practice'?practice(initial(kind),cpu):start(kind,undefined,mode==='cpu'?cpu:undefined)
      const played=localTurn(game,opening[kind])
      const raw=packGame(played)
      const key=mode==='shared'?'banbiyori-local-v1':'banbiyori-'+mode+'-v1-'+kind
      assert.ok(validEntry({key,value:raw,revision:0}))
      assert.equal(JSON.parse(raw).history,undefined)
      const restored=unpackGame(key,raw)
      assert.deepEqual(JSON.parse(JSON.stringify(restored.pos)),JSON.parse(JSON.stringify(played.pos)))
      assert.deepEqual(takeBack(restored).pos,JSON.parse(JSON.stringify(game.pos)))
    }
  })
}

test('only the authenticated owner can load a single film, lists stay small, and score insertion is atomic',async t=>{
  const {start,load,save,send}=fixture(t)
  await start(a)
  await start(b)
  const id='f'.repeat(32),result={id,level:'normal',blue:5,red:3,at:789}
  const score={key:'banbiyori-hockey-v1-'+id,value:JSON.stringify(result),revision:0}
  const data=recording({extra:72}).data
  const film={key:'banbiyori-hk-film-v1-'+id,value:JSON.stringify({v:1,result,side:0,data}),revision:0}
  assert.ok(film.value.length>100000&&film.value.length<200000)
  const get={op:'hockeyFilm',id}
  assert.deepEqual((await save(a,film)).saved,[false])
  assert.deepEqual((await save(a,film,score)).saved,[true,true])
  assert.deepEqual((await save(a,score,film)).saved,[true,true])
  const list=await load(a)
  assert.equal(list.entries.find(e=>e.key===film.key).value,'@')
  assert.ok(JSON.stringify(list).length<750)
  assert.deepEqual(list.entries.find(e=>e.key===score.key),{...score,revision:1})
  assert.equal((await send(b,get)).value,null)
  assert.equal((await send(a,get)).value,film.value)
  assert.equal((await send(null,get)).status,401)
  assert.equal((await send(c,get)).status,403)
  assert.equal((await send(a,get,{headers:{[profileHeader]:await tag(b)}})).status,403)
  assert.equal((await send(b,{...get,owner:await tag(a)})).status,400)
  for(const x of ['','A'.repeat(32),score.key,'../',null,{},[id]]){
    assert.equal((await send(a,{...get,id:x})).status,400)
  }
  const other={...score,value:JSON.stringify({...result,at:790})}
  assert.deepEqual((await save(b,other)).saved,[true])
  assert.deepEqual((await save(b,film)).saved,[false])
  assert.deepEqual((await save(b,film,score)).saved,[false,false])
  assert.equal((await send(b,get)).value,null)
  const changed={...film,value:JSON.stringify({v:1,result,side:0,data:recording().data})}
  assert.deepEqual((await save(a,changed,score)).saved,[false,true])
  assert.equal((await send(a,get)).value,film.value)
  assert.equal((await load(a)).entries.length,2)
})

for(const mixed of [false,true]){
  test('only members receive an authoritative completed hockey trace, mixed='+mixed,async t=>{
    const {room,start,db}=fixture(t)
    let now=1800000000000
    t.mock.method(Date,'now',()=>now)
    await start(a)
    await start(b)
    const host=await room(a,'create',{kind:'hockey',hk:1})
    const {code,table}=host
    const request=async(seat,op,extra={})=>{
      const who=seat===0?a:mixed?null:b
      const reply=await room(who,op,{code,table,hk:1,...(who?{}:{token:'2'.repeat(48)}),...extra})
      assert.equal(reply.hk,1,JSON.stringify(reply.error))
      assert.ok(!('tape' in reply))
      return reply
    }
    const stored=async()=>JSON.parse((await db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()).state)
    let live=await request(1,'join')
    const action=(seat,type,fields={})=>request(seat,'rink',{move:{type,round:live.round,run:live.run,...fields}})
    const ready=async()=>{
      await action(0,'ready')
      live=await action(1,'ready')
    }
    await ready()
    for(let i=0;i<240&&live.frame!==undefined&&live.finished===undefined;i++){
      assert.equal(live.film,undefined)
      const fields={start:live.frame,samples:Array(54).fill([58,790])}
      now+=1800
      await action(1,'play',fields)
      if(i===1)await action(1,'play',fields)
      live=await action(0,'play',fields)
      if(i===2){
        const tape=(await stored()).tape
        assert.ok(tape?.data)
        live=await action(1,'pause')
        now+=10000
        assert.deepEqual((await stored()).tape,tape)
        await ready()
      }
    }
    assert.ok(live.finished)
    const blue=timeline(live.film,0)
    assert.ok(blue)
    assert.equal(blue.duration,live.frame)
    assert.deepEqual(blue.frames.at(-1).score,live.rink.score)
    assert.equal((await request(0,'read')).film,live.film)
    assert.equal((await request(0,'read',{known:live.finished.id})).film,undefined)
    const light=await request(0,'read',{summary:true})
    assert.equal(light.film,undefined)
    assert.equal(light.filmDeferred,true)
    const joined=await request(0,'join',{summary:true})
    assert.equal(joined.filmDeferred,true)
    assert.equal(joined.film,undefined)
    assert.deepEqual(light.finished,live.finished)
    assert.equal((await request(1,'read',{summary:true})).filmDeferred,mixed?undefined:true)
    const other=await request(1,'read')
    if(mixed)assert.equal(other.film,undefined)
    else{
      assert.equal(other.film,live.film)
      assert.deepEqual(timeline(other.film,1).frames.at(-1).score,live.rink.score.slice().reverse())
    }
    assert.equal((await room(null,'read',{code,table,hk:1,token:'3'.repeat(48)})).error,'denied')
    await action(1,'again')
    live=await action(0,'again')
    assert.equal(live.frame,0)
    assert.equal(live.film,undefined)
    assert.equal((await stored()).tape,undefined)
    await ready()
    assert.equal((await stored()).tape.data.length,15)
    live=await action(0,'quit')
    assert.equal((await stored()).tape,undefined)
    assert.equal(live.film,undefined)
  })
}
