import test from 'node:test'
import assert from 'node:assert/strict'
import {nextThrow,finished,frames,marks,total,totals} from '../lib/bowling/score.ts'

const all=(n,pins)=>Array(n).fill(pins)

test('open frames, spares and strikes add their bonuses',()=>{
  assert.equal(total(all(20,0)),0)
  assert.equal(total(all(20,1)),20)
  assert.equal(totals([5,5,3,0,...all(16,0)])[9],16)
  assert.equal(totals([10,3,4,...all(16,0)])[9],24)
  assert.equal(totals([10,10,10,0,0,...all(12,0)])[9],60)
  assert.equal(total(all(12,10)),300)
  assert.equal(total(all(21,5)),150)
})
test('the tenth frame allows its bonus balls',()=>{
  const nine=all(18,0)
  for(const [last,score] of [[[10,10,10],30],[[10,9,1],20],[[9,1,10],20],[[9,0],9]]){
    const rolls=[...nine,...last]
    assert.equal(total(rolls),score)
    assert.ok(finished(rolls))
    assert.equal(frames(rolls).length,10)
  }
  for(const last of [[],[10],[10,10],[9,1],[5]])assert.equal(finished([...nine,...last]),false)
})
test('a running total waits for the bonus balls',()=>{
  assert.deepEqual(totals([]),all(10,null))
  assert.deepEqual(totals([3,4,10]).slice(0,3),[7,null,null])
  assert.deepEqual(totals([10,10]).slice(0,2),[null,null])
  assert.deepEqual(totals([10,10,2]).slice(0,3),[22,null,null])
  assert.deepEqual(totals([6,4]).slice(0,1),[null])
  assert.deepEqual(totals([6,4,5]).slice(0,2),[15,null])
  assert.equal(total([10,3]),16)
})
test('score sheet symbols',()=>{
  assert.deepEqual(marks([10],0),['X'])
  assert.deepEqual(marks([0,10],2),['-','/'])
  assert.deepEqual(marks([7,0],2),['7','-'])
  assert.deepEqual(marks([10,10,10],9),['X','X','X'])
  assert.deepEqual(marks([10,9,1],9),['X','9','/'])
  assert.deepEqual(marks([9,1,10],9),['9','/','X'])
  assert.deepEqual(marks([10,0,10],9),['X','-','/'])
})
test('next throw follows frame boundaries and stops after the tenth',()=>{
  const nine=all(18,0)
  assert.deepEqual(nextThrow([]),{frame:1,ball:1})
  assert.deepEqual(nextThrow([7]),{frame:1,ball:2})
  assert.deepEqual(nextThrow([10]),{frame:2,ball:1})
  assert.deepEqual(nextThrow([...nine,10]),{frame:10,ball:2})
  for(const last of [[10,10],[8,2]])assert.deepEqual(nextThrow([...nine,...last]),{frame:10,ball:3})
  for(const last of [[10,10,10],[8,2,9],[9,0]])assert.equal(nextThrow([...nine,...last]),null)
})
