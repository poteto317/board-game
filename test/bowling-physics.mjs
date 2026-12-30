import test from 'node:test'
import assert from 'node:assert/strict'
import {lane,path,roll,spots} from '../lib/bowling/physics.ts'
import {cueAt} from '../lib/bowling/replay.ts'

const full=()=>Array(10).fill(true)
const straight={x:0,aim:0,curve:0,power:60}

test('a ball without pins in the way rolls straight and curves as asked',()=>{
  assert.ok(path(straight).every(p=>p.x===0))
  assert.ok(Math.abs(path({...straight,aim:8}).at(-1).x-8)<.5)
  assert.ok(path({...straight,curve:-60}).at(-1).x<-2)
  assert.ok(path({...straight,curve:60}).at(-1).x>2)
})
test('leaving the lane before the pins is a gutter ball',()=>{
  const gutter=roll(full(),{x:18,aim:21,curve:100,power:20},true)
  assert.deepEqual([gutter.gutter,gutter.down],[true,[]])
  // Past the head pin the ball may run off the side without losing its pins.
  const late=roll(full(),{x:0,aim:7.5,curve:100,power:30})
  assert.equal(late.gutter,false)
})
test('pins that are not standing cannot be touched',()=>{
  const none=Array(10).fill(false)
  assert.deepEqual(roll(none,straight).down,[])
  const one=none.map((_,i)=>i===0)
  assert.deepEqual(roll(one,straight).down,[0])
  assert.deepEqual(roll(one,{...straight,aim:14}).down,[])
})
test('the same throw always gives the same result and always ends',()=>{
  let seed=3
  const random=()=>(seed=seed*48271%2147483647)/2147483647
  for(let n=0;n<150;n++){
    const shot={x:random()*36-18,aim:random()*42-21,curve:Math.round(random()*200-100),power:1+Math.floor(random()*100)}
    const a=roll(full(),shot),b=roll(full(),shot,true)
    assert.deepEqual(a.down,b.down)
    assert.ok(b.frames.length<1100)
  }
})
test('the pocket strikes while a flat hit and a wide one leave pins',()=>{
  assert.equal(roll(full(),{x:0,aim:2.5,curve:0,power:60}).down.length,10)
  assert.ok(roll(full(),{...straight,power:80}).down.length<10)
  assert.ok(roll(full(),{...straight,aim:20}).down.length<4)
})
test('the first pin touched is the one reached earliest, not the lowest number',()=>{
  // Both pins overlap the ball within one step; the nearer one is listed last, then first.
  const near={x:-3.1,y:300},far={x:3.9,y:301.3}
  const shot={x:0,aim:0,curve:0,power:100}
  const two=Array(2).fill(true)
  const a=roll(two,shot,false,[far,near]),b=roll(two,shot,false,[near,far])
  assert.deepEqual(a.down.map(i=>[far,near][i].x).sort(),b.down.map(i=>[near,far][i].x).sort())
})
test('a replay sounds the release and each fallen pin once per frame',()=>{
  const frame=n=>({ball:null,pins:spots.map((p,i)=>({...p,down:i<n}))})
  const frames=[0,0,0,2,2].map(frame)
  assert.deepEqual(frames.map((_,i)=>cueAt(frames,i)),[null,'roll',null,'pin',null])
  assert.equal(cueAt(frames,9),null)
  assert.equal(lane.half,21)
})