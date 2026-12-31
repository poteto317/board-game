import test from 'node:test'
import assert from 'node:assert/strict'
import {powerFor} from '../app/swipe.ts'

test('the stroke has a dead zone, a controllable range and a capped reach',()=>{
  assert.equal(powerFor(13.9,200),0)
  assert.equal(powerFor(14,200),1)
  assert.equal(powerFor(21.9,1800),0)
  assert.equal(powerFor(22,1800),1)
  assert.equal(powerFor(220,1800),100)
  assert.equal(powerFor(900,500),100)
  for(const span of [185,360,680,1280]){
    const powers=Array.from({length:260},(_,i)=>powerFor(i,span))
    assert.ok(powers.every((p,i)=>Number.isInteger(p)&&p>=0&&p<=100&&(!i||p>=powers[i-1])))
    assert.ok(powers[40]>0&&powers[40]<powers[60])
  }
})
