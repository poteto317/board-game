import test from 'node:test'
import assert from 'node:assert/strict'
import {courses,hz} from '../lib/tag/catalog.ts'
import {createMatch,step,touchRadius,initialIt} from '../lib/tag/match.ts'
import {stand} from '../lib/tag/motion.ts'

const east={x:1,y:0,dash:true}
function game(people=2){
  const m=createMatch({course:'meadow',seconds:60},['fox','cheetah','wolf','rabbit'].slice(0,people),0)
  m.tick=0
  return m
}
function place(m,seat,p){
  Object.assign(m.runners[seat],{x:p.x,y:p.y,speed:0})
}
function skip(m,n,input=[]){while(n-->0)step(m,input)}

test('人数に合わせて先発の鬼を均等に選び、3秒の間は動かない',()=>{
  for(const n of [2,3,4]){
    for(let i=0;i<n;i++)assert.equal(initialIt(n,()=>(i+0.5)/n),i)
    const m=game(n)
    const fresh=createMatch(m.options,m.runners.map(r=>r.actor),1)
    const before=structuredClone(fresh.runners)
    assert.equal(fresh.tick,-3*hz)
    skip(fresh,3*hz,[east])
    assert.equal(fresh.tick,0)
    assert.deepEqual(fresh.runners,before)
    assert.equal(fresh.limit,hz*60)
    step(fresh,[east])
    assert.ok(fresh.runners[0].x>before[0].x)
  }
})

test('壁越しは触れず、近い人を優先、同距離なら若い席の1人だけに交代',()=>{
  const m=game(4)
  const [a,b,c,d]=m.runners
  place(m,0,{x:154,y:216})
  place(m,1,{x:195,y:175})
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y)<touchRadius)
  step(m,[])
  assert.equal(m.it,0)
  place(m,0,{x:300,y:104})
  place(m,1,{x:341,y:104})
  place(m,2,{x:264,y:104})
  place(m,3,{x:336,y:104})
  step(m,[])
  assert.equal(m.it,2)
  assert.deepEqual([a.tags,b.tags,c.tags,d.tags],[1,0,0,0])
  skip(m,5,[stand,stand,east])
  assert.equal(c.x,264)
})

test('交代した鬼だけがダッシュを止めて1秒停止し、1.2秒後に他の人に触れられる',()=>{
  const m=game(3)
  const [a,b]=m.runners
  place(m,1,a)
  step(m,[stand,east])
  const {x,y}=b
  assert.equal(m.it,1)
  assert.equal(b.speed,0)
  assert.equal(b.dash,false)
  const start=a.x
  skip(m,30,[east,east])
  assert.ok(a.x>start)
  assert.deepEqual([b.x,b.y,b.speed,b.freeze],[x,y,0,0])
  step(m,[east,east])
  assert.ok(b.x>x)
  place(m,2,b)
  skip(m,4)
  assert.equal(m.it,1)
  step(m,[])
  assert.equal(m.it,2)
})

test('クモの巣が先に解けても交代後1秒までは動けない',()=>{
  const m=game(),trap=courses.meadow.traps.find(t=>t.kind==='web')
  place(m,1,trap)
  place(m,0,{x:trap.x+43,y:trap.y})
  step(m,[])
  const b=m.runners[1]
  assert.equal(m.it,1)
  assert.equal(b.stuck,27)
  skip(m,27,[stand,east])
  assert.equal(b.stuck,0)
  assert.equal(b.freeze,3)
  skip(m,3,[stand,east])
  assert.equal(b.x,trap.x)
  step(m,[stand,east])
  assert.ok(b.x>trap.x)
})

test('交代後1.2秒はタッチできず、その後も重なったままの元の鬼に戻らない',()=>{
  const m=game(3)
  place(m,1,m.runners[0])
  step(m,[])
  assert.equal(m.it,1)
  place(m,2,m.runners[0])
  skip(m,35)
  assert.equal(m.it,1)
  place(m,2,{x:350,y:106})
  skip(m,90)
  assert.equal(m.it,1)
  place(m,0,{x:300,y:106})
  step(m,[])
  place(m,0,m.runners[1])
  step(m,[])
  assert.equal(m.it,0)
})

for(const [kind,duration] of [['pit',42],['web',27]])test(kind+' は全員を別々に止め、同じ罠から出るまで二度落ちない',()=>{
  const m=game(),trap=courses.meadow.traps.find(t=>t.kind===kind)
  const [a,b]=m.runners
  place(m,0,trap)
  place(m,1,{x:trap.x+trap.r+8,y:trap.y})
  step(m,[])
  assert.equal(m.it,0)
  assert.equal(a.stuck,duration)
  assert.equal(b.stuck,0)
  const start=a.x
  place(m,1,trap)
  step(m,[east])
  assert.equal(b.stuck,duration)
  skip(m,duration-1,[east])
  assert.equal(a.x,start)
  assert.equal(a.stuck,0)
  assert.equal(b.stuck,1)
  skip(m,50)
  assert.equal(a.stuck,0)
  assert.equal(b.stuck,0)
  place(m,0,{x:trap.x-43,y:trap.y})
  step(m,[])
  place(m,0,trap)
  step(m,[])
  assert.equal(a.stuck,duration)
})

test('穴の中の逃走者にも交代し、交代制限が先に切れても罠が解けるまで触れない',()=>{
  const m=game(3),trap=courses.meadow.traps[0]
  place(m,1,trap)
  place(m,0,{x:trap.x+42,y:trap.y})
  place(m,2,{x:trap.x-44,y:trap.y})
  step(m,[])
  assert.equal(m.it,1)
  skip(m,42)
  assert.equal(m.it,1)
  step(m,[])
  assert.equal(m.it,2)
})

test('最終刻みも直前の鬼を除いて選び、終了後は勝敗や移動を変更しない',()=>{
  const m=game(4)
  place(m,1,m.runners[0])
  step(m,[])
  skip(m,50)
  m.tick=m.limit-1
  place(m,3,{x:m.runners[1].x+45,y:m.runners[1].y})
  step(m,[])
  assert.equal(m.it,3)
  assert.equal(m.tick,m.limit)
  const finished=structuredClone(m)
  skip(m,45,[east,east,east,east])
  assert.deepEqual(m,finished)
})
