import assert from 'node:assert/strict'
import test from 'node:test'
import {actorFor} from '../lib/player/access.ts'
import {playerApi} from '../lib/player/api.ts'
import {activeBook,openBook} from '../lib/player/book.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {validEntry} from '../lib/player/records.ts'
import {practiceKey,progress,recordVisit,remember,unsaved,visitFailed} from '../lib/poker/practice.ts'
import {startTry} from '../lib/training/track.ts'
import {examples,rows} from './poker-history-scenes.mjs'
import {storage} from './room-db.mjs'

const item={record:examples[0].result,seat:0,finding:{step:24}}
const prefix='banbiyori-poker-v1-drill-'
const key=prefix+item.record.id+'-0-24'
const track=startTry(undefined,'miss',1000)
const entry={key,value:JSON.stringify(track),revision:0}

test('only valid, bounded poker visits can be synced',()=>{
  assert.equal(practiceKey(item),key)
  assert.ok(validEntry(entry))
  assert.ok(validEntry({...entry,key:prefix+item.record.id+'-5-1024',revision:3}))
  for(const tail of ['6-1','1-0','1-10000','-1-1','0-1025','00-1','0-002','2-3-4','5-10 ']){
    assert.equal(validEntry({...entry,key:prefix+item.record.id+'-'+tail}),false)
  }
  for(const value of ['broken',null,'0',' '.repeat(32769)+entry.value,
    ...[{at:-1},{solo:-1},{hand:[1]},{earlier:[[1001,'miss']]},{earlier:null},
      {earlier:Array.from({length:101},(_,i)=>[i+1,'miss']),miss:102}]
      .map(edit=>JSON.stringify({...track,...edit}))]){
    assert.equal(validEntry({...entry,value}),false)
  }
  assert.equal(validEntry({...entry,revision:-1}),false)
  assert.equal(validEntry({...entry,key:key.replace(item.record.id,'wrong')}),false)
})

test('records stay in the owner book; a correction preserves the first attempt and prior success',async t=>{
  assert.equal(progress(item),undefined)
  assert.equal(remember(item,'miss'),undefined)
  const db=storage()
  t.after(()=>db.close())
  const origin='https://board.example'
  async function send(userId,body){
    const user={userId}
    const headers={origin,'Content-Type':'application/json',[profileHeader]:(await actorFor(user)).tag}
    const req=new Request(origin+'/api/player',{method:'POST',headers,body:JSON.stringify(body)})
    const res=await playerApi(req,db,user)
    return {status:res.status,...await res.json()}
  }
  for(const id of ['one','two'])assert.equal((await send(id,{op:'start',name:'つばめ'})).status,200)
  const saved=await send('one',{op:'save',entries:rows.slice(0,2).map(e=>({...e,revision:0}))})
  assert.deepEqual(saved.saved,[true,true])
  openBook({tag:(await actorFor({userId:'one'})).tag,name:'つばめ'},(await send('one',{op:'load'})).entries)
  const book=activeBook()
  t.after(()=>book.close())
  const request=globalThis.fetch
  t.after(()=>{globalThis.fetch=request})
  globalThis.fetch=async(_url,init)=>{
    const {status,...data}=await send('one',JSON.parse(init.body))
    return Response.json(data,{status})
  }
  const current=()=>JSON.parse(book.read(key))
  assert.equal(progress(item),undefined)
  assert.deepEqual(recordVisit(undefined,'solo'),{answer:'solo',at:undefined})
  const visit=recordVisit(item,'miss')
  const first=visit.at
  assert.equal(progress(item),'review')
  assert.equal(remember(item,'miss',first),first)
  assert.equal(current().miss,1)
  assert.equal(remember(item,'hint',first),first)
  assert.equal(remember(item,'solo',first),first)
  assert.equal(current().repaired,1)
  assert.equal(current().solo,0)
  assert.equal(current().last,'miss')
  assert.equal(progress(item),'solved')
  for(const change of [{seat:1},{record:examples[1].result},{finding:{step:4}}]){
    assert.equal(progress({...item,...change}),undefined)
  }
  const next=remember(item,'miss')
  assert.ok(next>first)
  assert.equal(visitFailed(item,{answer:'miss',at:first}),false)
  const late=remember(item,'solo',first)
  assert.equal(late,undefined)
  assert.equal(visitFailed(item,{answer:'miss',at:late}),true)
  const stale=recordVisit(item,'hint',visit)
  assert.equal(stale.answer,'miss')
  assert.equal(visitFailed(item,stale),true)
  assert.deepEqual(recordVisit(item,'solo',stale),stale)
  assert.equal(progress(item),'solved')
  assert.equal(current().repaired,1)
  for(const answer of ['solo','hint','reveal'])remember(item,answer)
  assert.deepEqual(current().earlier.map(v=>v[1]),['miss','miss','solo','hint'])
  assert.equal(current().last,'reveal')
  assert.equal(current().miss,2)
  await book.flush()
  assert.equal(book.state.sync,'saved')
  const loaded=(await send('one',{op:'load'})).entries
  assert.equal(loaded.length,3)
  assert.deepEqual(JSON.parse(loaded.find(e=>e.key===key).value),current())
  assert.deepEqual((await send('two',{op:'load'})).entries,[])
  for(const row of rows.slice(0,2))assert.equal(book.read(row.key),row.value)

  // Another device wins the next revision before this tab sends it.
  const newer={...entry,revision:1,value:JSON.stringify(startTry(current(),'miss',Date.now()))}
  assert.deepEqual((await send('one',{op:'save',entries:[newer]})).saved,[true])
  remember(item,'solo')
  await book.flush()
  assert.ok(unsaved(item))
  assert.ok(visitFailed(item,{answer:'miss',at:next}))
  assert.equal(remember(item,'solo'),undefined)
  book.close()
  assert.equal(remember(item,'miss'),undefined)
  assert.equal(progress(item),undefined)
})
