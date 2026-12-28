import test from 'node:test'
import assert from 'node:assert/strict'
import {activeBook,openBook} from '../lib/player/book.ts'
import {validEntry} from '../lib/player/records.ts'
import {capture} from '../lib/poker/replay.ts'
import {deal} from '../lib/poker/round.ts'
import {readReplay,replaySummary,replayPrefix,resultPrefix,recordResult,readResults} from '../lib/poker/records.ts'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {actorFor} from '../lib/player/access.ts'
import {act} from './poker-helpers.mjs'

test('旧成績の補完・重複・無効な再生記録は既存の収支や他のハンドを壊さない',()=>{
  const r=act(deal(2,'holdem',{dealer:0}),'fold')
  const row={id:'7'.repeat(32),at:4321,mode:'cpu',level:'normal',count:2,variant:'holdem',delta:-10}
  const tape=capture(r,0,row)
  assert.deepEqual(replaySummary(JSON.stringify(tape)),row)
  assert.equal(replaySummary('broken'),null)
  assert.equal(replaySummary(JSON.stringify({...tape,moves:[]})),null)
  assert.ok(recordResult(row,tape))
  assert.deepEqual(readResults(),[])
  assert.equal(readReplay(row),null)
  const other={...row,id:'8'.repeat(32),at:5000}
  openBook({tag:'0000000123',name:'本人'},[
    {key:resultPrefix+row.id,value:JSON.stringify(row),revision:1},
    {key:replayPrefix+other.id,value:'bad data',revision:1}
  ])
  try{
    assert.equal(readReplay(row),null)
    assert.ok(recordResult(row,tape))
    assert.ok(recordResult(row,tape))
    assert.deepEqual(readReplay(row).frames.at(-1).result,r.result)
    assert.equal(readReplay({...row,at:5}),null)
    assert.equal(recordResult({...row,delta:42},tape),false)
    assert.ok(recordResult(other))
    assert.equal(readReplay(other),null)
    assert.deepEqual(readResults(),[other,row])
    const next={...row,id:'9'.repeat(32),at:4000}
    assert.equal(recordResult(next,{...tape,result:next,deck:[]}),false)
    assert.deepEqual(readResults(),[other,row,next])
    assert.equal(activeBook().read(replayPrefix+next.id),null)
    assert.equal(readReplay(next),null)
    const entry={key:replayPrefix+row.id,value:JSON.stringify(tape),revision:0}
    assert.ok(validEntry(entry))
    for(const patch of [{revision:1},{value:'x'.repeat(32769)},{value:null},
      {key:replayPrefix+other.id},{value:JSON.stringify({...tape,seat:1})},{value:JSON.stringify({...tape,extra:1})}]){
      assert.equal(validEntry({...entry,...patch}),false)
    }
  }finally{activeBook().close()}
  assert.equal(readReplay(row),null)
  assert.equal(recordResult(row,tape),false)
})

test('保存APIで同じ本人の成績に一致する手順だけを受け入れ、補完と再送を許す',async t=>{
  const db=storage()
  t.after(()=>db.close())
  const origin='https://board.example'
  async function send(userId,body){
    const user={userId}
    const headers={origin,'Content-Type':'application/json',[profileHeader]:(await actorFor(user)).tag}
    const request=new Request(origin+'/api/player',{method:'POST',headers,body:JSON.stringify(body)})
    const response=await playerApi(request,db,user)
    return {status:response.status,...await response.json()}
  }
  for(const id of ['one','two'])assert.equal((await send(id,{op:'start',name:'つばめ'})).status,200)
  const save=(...entries)=>send('one',{op:'save',entries})
  const r=act(deal(2,'holdem',{dealer:0}),'fold')
  const result={id:'6'.repeat(32),at:8765,mode:'cpu',variant:'holdem',level:'normal',count:2,delta:-10}
  const score={key:resultPrefix+result.id,value:JSON.stringify(result),revision:0}
  const entry=patch=>({key:replayPrefix+result.id,value:JSON.stringify(capture(r,0,{...result,...patch})),revision:0})
  const wrong=entry({level:'hard'}),right=entry({})
  assert.deepEqual(await save(score,wrong),{status:409,saved:[true,false]})
  assert.deepEqual(await save(wrong),{status:409,saved:[false]})
  const conflict={...score,value:JSON.stringify({...result,level:'hard'})}
  assert.deepEqual(await save(wrong,conflict),{status:409,saved:[false,false]})
  assert.deepEqual(await save(right),{status:200,saved:[true]})
  assert.deepEqual(await save(right,score),{status:200,saved:[true,true]})
  assert.deepEqual(await send('two',{op:'save',entries:[right]}),{status:409,saved:[false]})
  assert.deepEqual((await send('two',{op:'load'})).entries,[])
  assert.deepEqual(await send('two',{op:'save',entries:[right,score]}),{status:200,saved:[true,true]})
  const saved=(await send('one',{op:'load'})).entries
  assert.equal(saved.length,2)
  assert.equal(saved.find(e=>e.key===right.key).value,right.value)
})
