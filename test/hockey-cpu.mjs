import test from 'node:test'
import assert from 'node:assert/strict'
import {aim,skill} from '../lib/hockey/cpu.ts'
import {field} from '../lib/hockey/physics.ts'

test('難度で追従速度と反応の間隔が変わる',()=>{
  const {easy,normal,hard}=skill
  assert.ok(easy.speed<normal.speed&&normal.speed<hard.speed)
  assert.ok(hard.delay<normal.delay&&normal.delay<easy.delay)
  assert.ok(hard.delay>0&&hard.speed<=1600)
})
test('強いCPUは壁で折り返したコースへ動く',()=>{
  const f=field()
  Object.assign(f.puck,{x:460,y:480,vx:570,vy:-500})
  const t=aim(f,'hard',()=>.5)
  assert.ok(t.x<230&&t.x>115)
  assert.ok(t.y<=160)
  assert.ok(aim(f,'easy',()=>.5).x>260)
})
test('操作前の相手の目標は使わず、近い球は自陣から打ち返しに行く',()=>{
  const f=field()
  Object.assign(f.puck,{x:205,y:238,vx:8,vy:33})
  for(const l of ['easy','normal','hard']){
    const t=aim(f,l,()=>.5)
    assert.ok(Math.abs(t.x-205)<55&&t.y>220&&t.y<=414)
    f.puck.y=810
    const defense=aim(f,l,()=>.5)
    assert.ok(defense.y<190&&defense.y>=36)
    f.puck.y=238
  }
})
