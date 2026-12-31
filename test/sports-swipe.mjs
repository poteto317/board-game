import test from 'node:test'
import assert from 'node:assert/strict'
import {powerFor} from '../app/swipe.ts'
import {guide,towards} from '../app/billiards/geometry.ts'
import {poolAction} from '../app/billiards/swipe.ts'
import {laneAction} from '../app/bowling/swipe.ts'
import {toLane,toScreen} from '../app/bowling/projection.ts'
import {rack,shoot,validMove} from '../lib/billiards/game.ts'
import {bowl,start,validShot} from '../lib/bowling/game.ts'
import {practice as poolPractice} from '../lib/billiards/lesson.ts'
import {practice as lanePractice} from '../lib/bowling/lesson.ts'

const stroke=(dx,dy,from={x:220,y:250},span=600)=>({
  from,to:{x:from.x+dx,y:from.y+dy},dx,dy,span,tap:Math.hypot(dx,dy)<8
})
const balls=rack(1).balls
const pool={balls,cue:balls[0],aim:{dx:1,dy:0},portrait:false,placing:false}
const shot={x:0,aim:0,curve:0,power:60}
const ball=toScreen(0,0)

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

test('a forward swipe breaks the rack in either orientation, with no aiming button',()=>{
  const wide=poolAction(stroke(190,0),pool)
  const tall=poolAction(stroke(2,-190),{...pool,portrait:true})
  assert.equal(wide.kind,'shoot')
  assert.deepEqual(tall,wide)
  assert.ok(validMove(rack(1),wide.shot))
  assert.deepEqual([wide.shot.dx,wide.shot.dy],[1,0])
  assert.ok(wide.shot.power>90)
  const cross=poolAction(stroke(80,60),{...pool,portrait:true})
  assert.deepEqual([cross.shot.dx,cross.shot.dy],[-.6,.8])
  assert.equal(cross.shot.power,powerFor(100,600))
  assert.equal(poolAction(stroke(10,0),pool).kind,'hold')
  assert.equal(poolAction({...stroke(3,3),tap:false},pool).kind,'hold')
})

test('a tap aims, placement cannot shoot or overlap another ball',()=>{
  const tap=stroke(0,0,{x:250,y:400})
  assert.equal(poolAction(tap,pool).kind,'aim')
  assert.equal(poolAction(stroke(3,0),pool).kind,'hold','a tap on the cue ball keeps the angle')
  const placing={...pool,placing:true}
  assert.deepEqual(poolAction(tap,placing),{kind:'place',point:tap.to})
  assert.deepEqual(poolAction(stroke(0,0,{x:250,y:400}),{...placing,portrait:true}),
    {kind:'place',point:{x:600,y:250}})
  for(const to of [balls[1],{x:-1,y:100},{x:0,y:0}]){
    assert.equal(poolAction({...stroke(120,0),to},placing).kind,'hold')
  }
})

test('bowling resolves direction and power from release, preserving position and hook',()=>{
  const base={...shot,x:3,aim:7,curve:-35}
  const result=laneAction(stroke(1,-100,ball),base)
  assert.deepEqual(result,{kind:'throw',shot:{...base,power:powerFor(100,600)}})
  const angled=laneAction(stroke(-45,-100,ball),base)
  assert.ok(angled.shot.aim<0)
  assert.equal(angled.shot.x,3)
  assert.ok(validShot(start(1),angled.shot))
  assert.equal(angled.shot.power,result.shot.power)
  assert.equal(laneAction(stroke(100,-100,ball),base).shot.aim,21)
  assert.equal(laneAction(stroke(120,-100,ball),base).kind,'stand')
  assert.equal(laneAction(stroke(120,-100,{x:50,y:50}),base).kind,'hold')
  assert.equal(laneAction(stroke(0,100,ball),base).kind,'hold')
  assert.equal(laneAction(stroke(0,-10,ball),base).kind,'hold')
  assert.equal(laneAction({...stroke(1,1,ball),tap:false},base).kind,'hold')
  assert.deepEqual(laneAction(stroke(0,0,toScreen(-8,720)),shot),{kind:'aim',aim:-8})
})

test('swiping along each lesson guide clears it, and an off-target swipe is possible',()=>{
  const a=poolPractice(),b=lanePractice()
  const cue={...pool,balls:a.game.balls,cue:a.game.balls[0],aim:a.shot,hint:a.shot}
  const hit=poolAction(stroke(50,30),cue)
  assert.equal(shoot(a.game,hit.shot).game.balls[1],null)
  assert.ok(shoot(a.game,poolAction(stroke(0,120),cue).shot).game.balls[1])
  assert.equal(bowl(b.game,laneAction(stroke(3,-42,ball),b.shot,b.shot).shot).mark,'strike')
  assert.notEqual(bowl(b.game,laneAction(stroke(93,-100,ball),b.shot,b.shot).shot).mark,'strike')
})

test('lesson assistance only adjusts the target and power, keeping the chosen stance and hook',()=>{
  const hint=lanePractice().shot,base={x:12,curve:75,aim:-9,power:20}
  const assist=laneAction(stroke(0,-120,toScreen(base.x,0)),base,hint)
  assert.deepEqual(assist,{kind:'throw',shot:{...base,aim:hint.aim,power:hint.power}})
  assert.ok(validShot(start(1),assist.shot))
})

test('perspective keeps pin deck and approach taps invertible and the far end narrower',()=>{
  for(const x of [-21,-13,0,7.2,21])for(const y of [0,40,350,687,688,720,752,800]){
    const p=toScreen(x,y),q=toLane(p.x,p.y)
    assert.ok(Math.abs(q.x-x)<1e-6&&Math.abs(q.y-y)<1e-6)
  }
  assert.ok(toScreen(21,720).x<toScreen(21,0).x)
})

test('the contact marker stops a diameter before the first ball and the target guide stops at the next',()=>{
  const start={x:100,y:250},first={x:300,y:250},second={x:400,y:250}
  const layout=[start,second,first,{x:155,y:290},null]
  const contact=guide(layout,start,{dx:1,dy:0})
  assert.deepEqual(contact,{x:270,y:250,target:first})
  assert.deepEqual(guide(layout,first,towards(contact,first)),{x:370,y:250,target:second})
  assert.deepEqual(guide(layout,first,{dx:0,dy:-1}),{x:300,y:15,target:null})
})

test('a calibrated fine aim survives a near-parallel stroke and yields to a different direction',()=>{
  const aim={dx:.8,dy:.6}
  const close=poolAction(stroke(90,70),{...pool,aim})
  assert.equal(close.shot.dx,aim.dx)
  assert.equal(close.shot.dy,aim.dy)
  const away=poolAction(stroke(60,80),{...pool,aim})
  assert.equal(away.shot.dx,.6)
  assert.equal(away.shot.dy,.8)
})
