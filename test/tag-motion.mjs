import test from 'node:test'
import assert from 'node:assert/strict'
import {actors,courses,width,height,radius,edge,hz} from '../lib/tag/catalog.ts'
import {spawn,move,stand,clearPath,open,distance} from '../lib/tag/motion.ts'

const east={x:1,y:0,dash:false}, blank={...courses.meadow,walls:[],traps:[]}
const all=Object.keys(actors)
function run(id,ticks,input=east,it=false){
  const r=spawn(id,{x:120,y:100})
  for(let i=0;i<ticks;i++)move(r,input,blank,it)
  return r
}

test('6人の上限、出足、旋回、持久力にそれぞれ違いがある',()=>{
  assert.equal(all.length,6)
  const rank=by=>[...all].sort((a,b)=>by(b)-by(a))
  assert.deepEqual(rank(id=>run(id,60).speed).slice(0,2),['cheetah','bison'])
  assert.equal(rank(id=>run(id,60).speed).at(-1),'rabbit')
  assert.equal(rank(id=>run(id,6).x)[0],'rabbit')
  assert.equal(rank(id=>run(id,6).x).at(-1),'bison')
  const turn=rank(id=>{
    const r=run(id,36)
    r.speed=155
    move(r,{...east,x:-1},blank,false)
    return Math.abs(r.angle)
  })
  assert.equal(turn[0],'tanuki')
  assert.equal(turn.at(-1),'cheetah')
  assert.equal(rank(id=>run(id,0).stamina)[0],'wolf')
  for(const id of all){
    assert.ok(run(id,60,east,true).speed>run(id,60).speed)
    assert.equal(run(id,60).speed,actors[id].speed)
  }
})

test('正規化した斜め移動、制動、静止中と壁への押しつけでダッシュを空費しない',()=>{
  const a=run('fox',30),b=run('fox',30,{...east,x:9,y:9})
  assert.ok(Math.abs(distance(b,{x:120,y:100})-(a.x-120))<0.001)
  move(a,stand,blank,false)
  assert.ok(a.speed>0&&a.speed<actors.fox.speed)
  for(let i=0;i<hz;i++)move(a,{...stand,dash:true},blank,false)
  assert.equal(a.speed,0)
  a.x=width-edge-radius
  for(let i=0;i<hz;i++)move(a,{...east,dash:true},blank,false)
  assert.equal(a.stamina,actors.fox.stamina)
  assert.equal(a.dash,false)
})

test('スタミナを使い切ったら回復を待ってからダッシュできる',()=>{
  for(const id of all){
    const r=run(id,0)
    let n=0
    const boost={...east,dash:true}
    while(!r.tired&&n<400){
      r.x=130
      move(r,boost,blank,false)
      n++
    }
    assert.equal(n,actors[id].stamina)
    assert.equal(r.stamina,0)
    for(let i=0;i<12;i++)move(r,boost,blank,false)
    assert.equal(r.dash,false)
    for(let i=0;i<400;i++)move(r,stand,blank,false)
    assert.equal(r.tired,false)
    assert.equal(r.stamina,actors[id].stamina)
    move(r,boost,blank,false)
    assert.ok(r.dash)
  }
})

test('全通路・開始点を結ぶ経路があり、罠を踏まずに全員の出発地点を行き来できる',()=>{
  assert.equal(Object.keys(courses).length,4)
  for(const c of Object.values(courses)){
    assert.equal(c.starts.length,4)
    assert.deepEqual(new Set(c.traps.map(t=>t.kind)),new Set(['pit','web']))
    for(const p of [...c.starts,...c.traps]){
      assert.ok(open(p,c,radius+12))
      for(const q of [...c.starts,...c.traps])if(q!==p)assert.ok(distance(p,q)>85)
    }
    for(const avoid of [false,true]){
      const cells=new Set()
      for(let y=0;y<=height;y+=10)for(let x=0;x<=width;x+=10){
        if(open({x,y},c)&&(!avoid||!c.traps.some(t=>distance(t,{x,y})<=t.r)))cells.add(y*1000+x)
      }
      const todo=[cells.values().next().value]
      for(const cell of todo)for(const d of [-10,10,-10000,10000])if(cells.delete(cell+d))todo.push(cell+d)
      assert.equal(cells.size,0,c.name)
    }
  }
})

test('最高速のダッシュで角に斜めから当たっても壁と外周を通過しない',()=>{
  for(const c of Object.values(courses)){
    for(const w of c.walls){
      assert.ok(!clearPath({x:w.x-30,y:w.y+2},{x:w.x+w.w+30,y:w.y+2},c,0))
      for(const a of [0,.01,.7,1.4,2,3,4,5,6]){
        const x=Math.cos(a),y=Math.sin(a),r=spawn('cheetah',c.starts[0])
        const center={x:w.x+w.w/2,y:w.y+w.h/2}
        for(let n=0;n<90;n++){
          const p={x:center.x-x*n*5,y:center.y-y*n*5}
          if(open(p,c)){Object.assign(r,p);break}
        }
        r.angle=a
        r.speed=360
        for(let i=0;i<50;i++){
          move(r,{x,y,dash:true},c,true)
          assert.ok(open(r,c,radius-0.0001))
        }
      }
    }
  }
})

// Each competitor steers at the same waypoints with the same arrival radius.
function race(id,c,points,dash=false,stop=false){
  const [[x,y],...path]=points
  const r=spawn(id,{x,y})
  let time=0
  for(const [tx,ty] of path){
    while(distance(r,{x:tx,y:ty})>33){
      move(r,{x:tx-r.x,y:ty-r.y,dash},c,false)
      assert.ok(!c.traps.some(t=>distance(t,r)<=t.r),id+' trap '+c.name)
      assert.ok(++time<1800,id+' '+c.name+' at '+[r.x,r.y]+' to '+[tx,ty])
    }
    if(stop)while(r.speed>0){move(r,stand,c,false);time++}
  }
  return time
}
test('地形と相性のよい走り方で実コースの区間タイムが縮まる',t=>{
  const straight=id=>race(id,courses.meadow,[[90,102],[812,102]])
  const turns=id=>race(id,courses.woods,[[94,104],[344,104],[344,296],[536,296],[536,102],[798,102]])
  const starts=id=>race(id,courses.ruins,[[196,360],[324,360],[450,360],[576,360],[704,360]],false,true)
  const loop=id=>race(id,courses.coast,[[100,100],[800,100],[800,620],[100,620],[100,100]],true)
  for(const [f,a,b] of [[straight,'cheetah','rabbit'],[turns,'tanuki','cheetah'],[starts,'rabbit','bison'],[loop,'wolf','fox']]){
    const fast=f(a),slow=f(b)
    t.diagnostic(f.name+' '+a+' '+fast+' < '+b+' '+slow)
    assert.ok(fast<slow)
  }
})
