import test from 'node:test'
import assert from 'node:assert/strict'
import {recording} from './hockey-film-fixture.mjs'
import {filmPrefix} from '../lib/hockey/archive.ts'
import {saveHockey,hockeyPrefix} from '../lib/hockey/records.ts'
import {Book,openBook,activeBook} from '../lib/player/book.ts'

const settle=()=>new Promise(resolve=>setImmediate(resolve))

test('a slow replay never blocks its score, the next score or a room change',async t=>{
  openBook({tag:'0000000001',name:'テスト'},[])
  const book=activeBook()
  t.after(()=>book.close())
  const a={id:'f'.repeat(32),at:1000,blue:5,red:3,level:'hard'}
  const b={...a,id:'b'.repeat(32),at:2000}
  const film=filmPrefix+a.id,seat='banbiyori-seat-v1'
  const confirmed=[],requests=[]
  let hold,failed=true
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    const {entries}=JSON.parse(body)
    const keys=entries.map(e=>e.key)
    requests.push(keys)
    if(failed&&body.length>100000){
      await new Promise(resolve=>{hold=resolve})
      throw new DOMException('slow','AbortError')
    }
    confirmed.push(...keys)
    return Response.json({saved:keys.map(()=>true)})
  })
  assert.ok(saveHockey(a,recording({extra:72}).data))
  await settle()
  assert.equal(typeof hold,'function')
  assert.deepEqual(confirmed,[hockeyPrefix+a.id])
  assert.equal(book.changed(),true)
  assert.ok(saveHockey(b))
  assert.ok(book.write(seat,'next seat'))
  await settle()
  assert.deepEqual(confirmed,[hockeyPrefix+a.id,hockeyPrefix+b.id,seat])
  hold()
  await settle()
  assert.equal(book.state.sync,'retry')
  assert.equal(book.changed(),true)
  failed=false
  await book.flush()
  assert.equal(book.state.sync,'saved')
  assert.equal(book.changed(),false)
  assert.deepEqual(confirmed,[hockeyPrefix+a.id,hockeyPrefix+b.id,seat,film])
  assert.deepEqual(requests.filter(keys=>keys.includes(film)),[[film],[film]])
})

for(const mode of ['record','detail'])test('the retry action stays visible when another '+mode+' arrives during backoff',async t=>{
  const book=new Book({tag:'0000000001',name:'テスト'},[])
  t.after(()=>book.close())
  let calls=0
  t.mock.method(globalThis,'fetch',async(url,{body})=>{
    if(++calls===1)return new Response(null,{status:503})
    return Response.json({saved:JSON.parse(body).entries.map(()=>true)})
  })
  book.write('a','first',mode)
  await settle()
  assert.equal(book.state.sync,'retry')
  book.write('b','second',mode)
  assert.equal(book.state.sync,'retry')
  await settle()
  assert.equal(book.state.sync,'retry')
  assert.equal(calls,1)
  await book.flush()
  assert.equal(book.state.sync,'saved')
  assert.equal(book.changed(),false)
})
