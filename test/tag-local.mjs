import assert from 'node:assert/strict'
import test from 'node:test'
import {local} from '../app/tag/local.ts'
import {stand} from '../lib/tag/motion.ts'
import {hz} from '../lib/tag/catalog.ts'

const setup={actor:'cheetah',players:4,level:'normal',options:{course:'coast',seconds:30}}
test('CPU戦は描画間隔が変わっても経過時間の端数を持ち越し、開始前は操作で動かない',()=>{
  const e=local(setup)
  const m=e.initial
  const move={x:1,y:0,dash:true}
  const start=m.runners[0].x
  assert.equal(m.runners[0].actor,'cheetah')
  assert.equal(new Set(m.runners.map(p=>p.actor)).size,4)
  assert.equal(e.frame(move,1/60).tick,-3*hz)
  assert.equal(e.frame(move,1/60).tick,-3*hz+1)
  assert.equal(e.frame(move,2).tick,-hz+1)
  assert.equal(e.frame(move,(hz-1)/hz).tick,0)
  assert.equal(m.runners[0].x,start)
  assert.equal(e.frame(move,1/hz).tick,1)
  assert.ok(m.runners[0].x>start)
  assert.equal(e.finish(),undefined)
})

test('CPU戦の終了処理は最終刻みで一度だけ実行し、遅れた描画でも結果を変えない',t=>{
  let now=1800000000000
  t.mock.method(Date,'now',()=>now)
  const e=local({...setup,players:2})
  const m=e.initial
  assert.equal(e.frame(stand,33-1/hz).tick,m.limit-1)
  assert.equal(e.finish(),undefined)
  assert.equal(e.frame(stand,.1).tick,m.limit)
  const end=e.finish(),final=structuredClone(m)
  assert.match(end.id,/^[0-9a-f]{32}$/)
  assert.equal(end.at,now)
  now+=1000
  assert.deepEqual(e.frame({x:0,y:1,dash:true},1),final)
  assert.equal(e.finish(),end)
})
