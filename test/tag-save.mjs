import assert from 'node:assert/strict'
import test from 'node:test'
import {openBook,activeBook} from '../lib/player/book.ts'
import {saveTag,tagPrefix,tagSaveStatus} from '../lib/tag/records.ts'

const win={id:'e'.repeat(32),at:200,actor:'wolf',course:'woods',tags:4,won:true,players:3,level:'easy',seconds:60}
const loss={...win,id:'f'.repeat(32),won:false}
const online={...win,id:'c'.repeat(32),level:'online'}

test('席だけの競合は成功、本人の成績の競合は失敗、再送中は保留と判定する',async t=>{
  openBook({tag:'A000000001',name:'こずえ'},[])
  const b=activeBook()
  t.after(()=>b.close())
  let retry=true
  t.mock.method(globalThis,'fetch',async(_,init)=>{
    const {entries}=JSON.parse(init.body)
    if(retry&&entries.some(e=>e.key===tagPrefix+online.id))return new Response('',{status:503})
    return Response.json({saved:entries.map(e=>[tagPrefix+win.id,tagPrefix+online.id].includes(e.key))})
  })
  assert.ok(b.write('banbiyori-seat-v1','{}'))
  assert.ok(saveTag(win))
  assert.equal(tagSaveStatus(win),'saving')
  await b.flush()
  assert.equal(b.state.sync,'conflict')
  assert.ok(b.hasConflict('banbiyori-seat-v1'))
  assert.equal(tagSaveStatus(win),'saved')
  assert.equal(tagSaveStatus({...win,won:false}),'failed')
  assert.ok(saveTag(loss))
  await b.flush()
  assert.equal(tagSaveStatus(loss),'failed')
  assert.ok(saveTag(online))
  await b.flush()
  assert.equal(tagSaveStatus(win),'saved')
  assert.equal(tagSaveStatus(online),'retry')
  retry=false
  await b.flush()
  assert.equal(tagSaveStatus(online),'saved')
})
