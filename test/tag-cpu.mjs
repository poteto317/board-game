import test from 'node:test'
import assert from 'node:assert/strict'
import {courseIds,courses,hz,actorIds} from '../lib/tag/catalog.ts'
import {createMatch,step} from '../lib/tag/match.ts'
import {distance,open,stand} from '../lib/tag/motion.ts'
import {brain,think} from '../lib/tag/cpu.ts'
import {levels} from '../lib/cpu/level.ts'
const setup=(course,actors=['fox','wolf'],it=0)=>({...createMatch({course,seconds:30},actors,it),tick:0})
function simulate(m,level,steps,control=()=>true){
  const bots=m.runners.map(()=>brain())
  let stalled=0,longest=0,last={...m.runners[0]},stops=0
  for(let t=0;t<steps;t++){
    const a=m.runners[0]
    const was=a.stuck
    step(m,m.runners.map((_,i)=>control(i)?think(bots[i],m,i,level):stand))
    if(!was&&a.stuck)stops++
    if(a.stuck||a.freeze||distance(a,last)>20){
      stalled=0
      last={...a}
    }else longest=Math.max(++stalled,longest)
    for(const r of m.runners)assert.ok(open(r,courses[m.options.course],19.999))
  }
  return {longest,stops}
}
test('鬼は壁を回り込み、全マップで静止した相手を捕まえられる',()=>{
  for(const course of courseIds)for(const actor of actorIds){
    const m=setup(course,[actor,'wolf'])
    simulate(m,'normal',12*hz,i=>!i)
    assert.equal(m.it,1,course+' '+actor)
  }
})
test('近づく鬼から離れ、交代したら狙いを変える',()=>{
  const m=setup('meadow',['fox','wolf'],1),[a,b]=m.runners
  b.x=a.x+135
  b.y=a.y
  simulate(m,'hard',hz,i=>!i)
  assert.ok(distance(a,b)>160)
  const bot=brain()
  m.it=0
  think(bot,m,0,'normal')
  m.it=1
  think(bot,m,0,'normal')
  assert.equal(bot.it,1)
})

test('穴をよけられる経路なら回り込んで静止した相手を追う',()=>{
  const m=setup('meadow')
  const [a,b]=m.runners
  Object.assign(a,{x:482,y:99})
  Object.assign(b,{x:482,y:359})
  const {stops}=simulate(m,'hard',2.5*hz,i=>!i)
  assert.equal(stops,0)
  assert.equal(m.it,1)
})
test('2〜4人・4コース・3段階を完走し、壁の前で長く停止しない',t=>{
  let longest=0,matches=0,total=0
  for(const level of levels)for(const course of courseIds)for(const n of [2,3,4]){
    const ids=Array.from({length:n},(_,i)=>actorIds[(i+matches)%actorIds.length])
    const m=setup(course,ids,matches%n)
    const result=simulate(m,level,m.limit)
    assert.equal(m.tick,m.limit)
    assert.ok(result.longest<3*hz,[level,course,ids,result.longest].join(' '))
    longest=Math.max(longest,result.longest)
    total+=m.runners.reduce((n,r)=>n+r.tags,0)
    matches++
  }
  t.diagnostic([matches+' matches',total+' tags',longest+' ticks at one spot'].join(', '))
  assert.ok(total>matches)
})

test('柵や穴の近くで止まった人を追う鬼が同じ分岐を回り続けない',()=>{
  const trials=[
    ['meadow','bison','wolf','normal',45,50],
    ['meadow','bison','wolf','normal',45,51],
    ['coast','fox','cheetah','easy',15,80],
    ['coast','wolf','cheetah','easy',15,80],
    ['coast','tanuki','wolf','easy',15,80],
    ['coast','tanuki','fox','easy',15,80]
  ]
  const failed=[]
  for(const [course,human,cpu,level,degrees,ticks] of trials){
    const m=setup(course,[human,cpu],1),bot=brain(),angle=degrees*Math.PI/180
    const dash={x:Math.cos(angle),y:Math.sin(angle),dash:true}
    while(m.it===1&&m.tick<ticks+hz*10){
      step(m,[m.tick<ticks?dash:stand,think(bot,m,1,level)])
    }
    if(m.it!==0)failed.push([course,human,cpu,level,ticks])
  }
  assert.deepEqual(failed,[])
})
