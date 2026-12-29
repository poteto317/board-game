import test from 'node:test'
import assert from 'node:assert/strict'
import {guestRecordKey,clearGuestRecords} from '../lib/player/guestCleanup.ts'

const rows=['banbiyori-hockey-v1-old','banbiyori-hk-film-v1-old','seat-000012','banbiyori-seat-v1','banbiyori-local-v1',
  'banbiyori-result-v1-incomplete','banbiyori-drill-v1-invalid',
  'banbiyori-drill-stats-v1-1','banbiyori-drill-seat-v1-x','banbiyori-drill-daily-v1-last',
  ...['reversi','chess','gomoku','go','shogi'].flatMap(k=>
    ['cpu','practice','coach','tutorial','drill-daily'].map(m=>'banbiyori-'+m+'-v1-'+k)),
  ...['shared','cpu','practice','coach','result-x','seat-x','study','lessons'].map(s=>'banbiyori-mj-v1-'+s)]
const safe=['seat-12345','seat-1234567','seat-other','banbiyori-player-mode','banbiyori-player-exit',
  'banbiyori-settings-v1-go','banbiyori-push','banbiyori-audio','banbiyori-hints','unrelated',
  'banbiyori-mj-v1-settings','banbiyori-drill-daily-v1-else','banbiyori-local-v11','banbiyori-cpu-v1-unknown']

test('match only the old game, practice and room keys, including corrupt rows',()=>{
  for(const k of rows)assert.equal(guestRecordKey(k),true,k)
  for(const k of safe)assert.equal(guestRecordKey(k),false,k)
})

function simulate(t,{deny,fail,db='onsuccess'}={}){
  const actual=new Set([...rows,...safe]),deleted=[]
  const blocked=()=>{throw new Error('blocked')}
  const local={
    get length(){return actual.size},
    key:i=>[...actual][i],
    removeItem(k){if(k===fail)blocked();actual.delete(k)},
    getItem:blocked,clear:blocked
  }
  const idb={deleteDatabase(name){
    deleted.push(name)
    const request={}
    queueMicrotask(()=>request[db]())
    return request
  }}
  for(const [key,storage] of Object.entries({indexedDB:idb,localStorage:local})){
    const before=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{get:key===deny?blocked:()=>storage,configurable:true})
    t.after(()=>before?Object.defineProperty(globalThis,key,before):Reflect.deleteProperty(globalThis,key))
  }
  return {actual,deleted}
}
test('remove every owned key without reading its value or touching other databases',async t=>{
  const {actual,deleted}=simulate(t)
  assert.equal(await clearGuestRecords(),true)
  assert.deepEqual(deleted,['banbiyori-results'])
  assert.deepEqual([...actual],safe)
  assert.equal(await clearGuestRecords(),true)
})
test('one failed item does not prevent the rest of the purge',async t=>{
  const {actual,deleted}=simulate(t,{fail:rows[1]})
  assert.equal(await clearGuestRecords(),false)
  assert.deepEqual([...actual],[rows[1],...safe])
  assert.deepEqual(deleted,['banbiyori-results'])
})
test('locked localStorage does not prevent database deletion',async t=>{
  const {deleted}=simulate(t,{deny:'localStorage'})
  assert.equal(await clearGuestRecords(),false)
  assert.deepEqual(deleted,['banbiyori-results'])
})
for(const opts of [{deny:'indexedDB'},{db:'onerror'}]){
  test('local data removed despite '+(opts.deny||opts.db),async t=>{
    const {actual}=simulate(t,opts)
    assert.equal(await clearGuestRecords(),false)
    assert.deepEqual([...actual],safe)
  })
}
