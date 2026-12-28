import assert from 'node:assert/strict'
import test from 'node:test'
import {Clock} from '../lib/hockey/clock.ts'
import {createMatch,step} from '../lib/hockey/match.ts'

function simulate(fps){
  const m=createMatch('normal',()=>.42),clock=new Clock()
  let ticks=0
  for(let frame=0;frame<=fps*6;frame++){
    clock.advance(500+frame*1000/fps,()=>{
      ticks++
      step(m,[{x:260+Math.sin(ticks*.03)*171,y:760},null])
    })
  }
  assert.equal(ticks,1440)
  return {field:m.field,phase:m.phase,score:m.score}
}
test('30fpsと60fpsと120fpsで同時刻・同入力なら盤面と速度が一致',()=>{
  assert.deepEqual(simulate(30),simulate(60))
  assert.deepEqual(simulate(120),simulate(60))
})
test('中断時間は開始待ちと得点表示の残り時間に含まれない',()=>{
  for(const phase of ['ready','goal']){
    const c=new Clock(),m=createMatch('duo')
    m.phase=phase
    const frame=at=>c.advance(at,()=>step(m,[null,null]))
    frame(0);frame(13)
    const before=m.wait
    c.pause()
    frame(6500)
    assert.equal(m.wait,before)
    frame(6504)
    assert.ok(m.wait<before)
    assert.ok(m.wait>before-.005)
  }
})
test('重い処理による長い間隔で試合が一気に進まない',()=>{
  const c=new Clock()
  let n=0
  c.advance(0,()=>n++)
  c.advance(20000,()=>n++)
  assert.ok(n>0&&n<=24)
})
