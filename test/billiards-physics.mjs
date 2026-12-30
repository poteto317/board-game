import test from 'node:test'
import assert from 'node:assert/strict'
import {table,simulate,free,nearest} from '../lib/billiards/physics.ts'

const only=map=>Array.from({length:16},(_,i)=>map[i]??null)
const east={dx:1,dy:0,power:30}

test('a ball rolls, slows down and stops',()=>{
  const t=simulate(only({0:{x:100,y:250}}),east,true)
  assert.ok(t.balls[0].x>150&&t.balls[0].x<1000)
  assert.equal(t.balls[0].y,250)
  assert.equal(t.first,null)
  assert.deepEqual(t.potted,[])
  assert.deepEqual(t.frames.at(-1),t.balls)
})
test('cushions reflect and pockets capture',()=>{
  const back=simulate(only({0:{x:900,y:100}}),{dx:1,dy:0,power:50})
  assert.ok(back.balls[0].x<900,'bounced off the right cushion')
  const sunk=simulate(only({0:{x:500,y:250}}),{dx:0,dy:-1,power:60})
  assert.equal(sunk.balls[0],null)
  assert.deepEqual(sunk.potted,[0])
})
test('the first contact moves the object ball',()=>{
  const t=simulate(only({0:{x:100,y:250},3:{x:300,y:250},5:{x:600,y:250}}),{dx:1,dy:0,power:50})
  assert.equal(t.first,3)
  assert.ok(t.balls[3].x>300)
})
test('random shots always end with legal positions and repeat exactly',()=>{
  let seed=7
  const random=()=>(seed=seed*48271%2147483647)/2147483647
  let balls=only(Object.fromEntries(Array.from({length:16},(_,i)=>[i,{x:60+(i%4)*240,y:60+Math.floor(i/4)*120}])))
  for(let n=0;n<60;n++){
    if(!balls[0])balls[0]=nearest(balls,{x:220,y:250})
    const x=random()*2-1,y=random()*2-1,l=Math.sqrt(x*x+y*y)
    const shot={dx:x/l,dy:y/l,power:1+Math.floor(random()*100)}
    const a=simulate(balls,shot),b=simulate(balls,shot,true)
    assert.deepEqual(a.balls,b.balls)
    balls=a.balls
    for(const [i,p] of balls.entries())if(p){
      assert.ok(p.x>=table.r&&p.x<=table.w-table.r&&p.y>=table.r&&p.y<=table.h-table.r)
      for(const q of balls.slice(i+1))if(q)assert.ok(Math.hypot(p.x-q.x,p.y-q.y)>table.r*2-1.5)
    }
  }
})
test('free rejects overlaps and the outside; nearest finds room',()=>{
  const balls=only({1:{x:220,y:250}})
  assert.equal(free(balls,{x:220,y:260}),false)
  assert.equal(free(balls,{x:5,y:250}),false)
  assert.equal(free(balls,{x:220,y:300}),true)
  const spot=nearest(balls,{x:220,y:250})
  assert.ok(free(balls,spot)&&Math.hypot(spot.x-220,spot.y-250)<40)
})
test('a replay sounds the strike and every pot, including the last frame',async()=>{
  const {cueAt}=await import('../lib/billiards/replay.ts')
  const two=only({0:{x:1,y:1},1:{x:2,y:2}}),one=only({0:{x:1,y:1}})
  const frames=[two,two,two,one]
  assert.deepEqual([0,1,2,3,4].map(i=>cueAt(frames,i)),[null,'strike',null,'drop',null])
})
test('the first ball is the one touched earliest, not the lowest number',()=>{
  // Both balls overlap the cue within the same step; ball 10 is reached first.
  const balls=only({0:{x:100,y:250},2:{x:133,y:262},10:{x:131,y:239}})
  const shot={dx:1,dy:0,power:100}
  assert.equal(simulate(balls,shot).first,10)
  const mirrored=only({0:{x:100,y:250},10:{x:133,y:262},2:{x:131,y:239}})
  assert.equal(simulate(mirrored,shot).first,2)
})
