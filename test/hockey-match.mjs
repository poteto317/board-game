import test from 'node:test'
import assert from 'node:assert/strict'
import {createMatch,step} from '../lib/hockey/match.ts'
import {aim} from '../lib/hockey/cpu.ts'
import {dt} from '../lib/hockey/physics.ts'

const idle=[null,null]
function run(m,n,input=idle){for(let i=0;i<n;i++)step(m,input)}
function until(m,phase){
  for(let i=0;i<1200&&m.phase!==phase;i++)step(m,idle)
  assert.equal(m.phase,phase)
}
function score(m,side){
  Object.assign(m.field.puck,{x:260,y:side?918:-18,vx:0,vy:910*(side?1:-1)})
  step(m,idle)
}
test('開始待ちでは操作や得点なし。サーブは中央から両方向に出る',()=>{
  const signs=new Set()
  for(const seed of [.15,.75]){
    const m=createMatch('duo',()=>seed)
    run(m,100,[{x:45,y:825},{x:475,y:37}])
    assert.equal(m.phase,'ready')
    assert.deepEqual(m.score,[0,0])
    assert.equal(m.field.pads[0].x,260)
    until(m,'play')
    assert.equal(m.field.puck.x,260)
    assert.notEqual(m.field.puck.vx,0)
    signs.add(Math.sign(m.field.puck.vy))
  }
  assert.deepEqual(signs,new Set([-1,1]))
})
test('得点は1回だけ、失点側へ配球、5対4で進行が止まる',()=>{
  const m=createMatch('duo',()=>.25)
  for(let i=0;i<9;i++){
    until(m,'play')
    if(i)assert.equal(Math.sign(m.field.puck.vy),i%2===1?-1:1)
    score(m,i%2)
    run(m,70)
    assert.deepEqual(m.score,[1+Math.floor(i/2),Math.ceil(i/2)])
    assert.equal(m.phase,i===8?'over':'goal')
  }
  const end=JSON.stringify(m)
  run(m,1500,[{x:24,y:600},null])
  assert.equal(JSON.stringify(m),end)
  assert.deepEqual(m.score,[5,4])
})
test('動かない球と横往復は無得点の仕切り直しになる',()=>{
  for(const vx of [0,1200]){
    const m=createMatch('duo')
    until(m,'play')
    Object.assign(m.field.puck,{vx,vy:0})
    for(let i=0;i<2400&&m.phase==='play';i++)step(m,idle)
    assert.equal(m.phase,'ready')
    assert.deepEqual(m.score,[0,0])
    until(m,'play')
    assert.ok(m.field.puck.vy)
  }
})
test('端の壁に押し付けたままの球は反発速度があっても無得点で仕切り直す',()=>{
  for(const side of [0,1]){
    const m=createMatch('duo')
    until(m,'play')
    Object.assign(m.field.puck,{x:100,y:side?19:881,vx:0,vy:side?180:-180})
    Object.assign(m.field.pads[side],{x:100,y:side?100:800})
    const input=[null,null]
    input[side]={x:100,y:side?20:880}
    run(m,240,input)
    assert.equal(m.phase,'play')
    run(m,480,input)
    assert.equal(m.phase,'ready')
    assert.deepEqual(m.score,[0,0])
    until(m,'play')
    assert.ok(m.field.puck.vy)
  }
})
test('移動・打撃・ゴールの操作練習。自陣の失点は成功にしない',()=>{
  const m=createMatch('lesson')
  assert.equal(m.lesson,0)
  assert.ok(m.field.solo)
  run(m,850)
  assert.equal(m.lesson,0)
  run(m,32,[{x:42,y:770},null])
  assert.equal(m.lesson,1)
  run(m,260)
  run(m,48,[{x:260,y:486},null])
  assert.equal(m.lesson,2)
  run(m,220)
  score(m,1)
  assert.notEqual(m.phase,'over')
  assert.equal(m.lesson,2)
  run(m,200)
  run(m,48,[{x:260,y:486},null])
  until(m,'over')
  assert.deepEqual(m.score,[0,0])
})
test('ゆっくり動かして触れた打撃も有効。今も打ち合っている試合を時間で切らない',()=>{
  const m=createMatch('lesson')
  m.lesson=1
  m.field.puck.y=620
  m.field.pads[0].y=675.01
  step(m,[{x:260,y:674.96},null])
  assert.equal(m.lesson,2)
  const match=createMatch('duo')
  until(match,'play')
  match.rally=19.999
  Object.assign(match.field.puck,{x:260,y:722,vy:950,vx:0})
  step(match,idle)
  assert.equal(match.phase,'play')
  assert.ok(match.field.puck.vy<0)
})

test('赤の操作はCPU戦に干渉しない。3段階とも継続して打ち返す',()=>{
  for(const level of ['easy','normal','hard']){
    const a=createMatch(level,()=>.3),b=createMatch(level,()=>.3)
    let moved=false
    for(let i=0;i<1200;i++){
      step(a,idle);step(b,[null,{x:45,y:38}])
      if(a.field.pads[1].x!==260)moved=true
      assert.ok(a.field.pads[1].y<=414)
      assert.deepEqual(a.field,b.field)
    }
    assert.ok(moved)
  }
})
test('固定乱数で各難度との試合を完走し、無限ラリーや不正な得点を検出する',()=>{
  for(const level of ['easy','normal','hard']){
    let seed=3834
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let n=0;n<4;n++){
      const m=createMatch(level,random)
      for(let i=0;i<300/dt&&m.phase!=='over';i++)step(m,idle)
      assert.equal(m.phase,'over',level+' game '+n)
      assert.equal(Math.max(...m.score),5)
      assert.ok(Math.min(...m.score)<5)
    }
  }
})
test('同じ相手と固定条件で対戦すると上位ほど勝ち越す',()=>{
  const mirror=b=>({x:520-b.x,y:900-b.y,vx:-b.vx,vy:-b.vy})
  const wins=['easy','normal','hard'].map(level=>{
    let seed,count=0
    const random=()=>((seed=seed*16807%2147483647)/2147483647)
    for(let game=0;game<24;game++){
      seed=873+game*1229
      const m=createMatch(level,random)
      let target
      for(let j=0;j<240*600&&m.phase!=='over';j++){
        const f=m.field
        if(j%32===0)target=aim({puck:mirror(f.puck),pads:[mirror(f.pads[1]),mirror(f.pads[0])]},'normal',random)
        const b=f.pads[0],dx=520-target.x-b.x,dy=900-target.y-b.y
        const k=Math.min(1,580/240/(Math.hypot(dx,dy)||1))
        step(m,[{x:b.x+k*dx,y:b.y+k*dy},null])
      }
      assert.equal(m.phase,'over',level+' game '+game+' points '+m.score+' seconds since last strike '+m.rally.toFixed(2))
      if(m.score[1]>m.score[0])count++
    }
    return count
  })
  assert.ok(wins[0]<wins[1]&&wins[1]<wins[2]&&wins[2]>=15,wins.join('/'))
})
test('2人が壁ぎわで挟んだまま小刻みに震える球は無得点で仕切り直す',()=>{
  for(const right of [false,true]){
    const x=n=>right?520-n:n
    const m=createMatch('duo')
    until(m,'play')
    Object.assign(m.field.puck,{x:x(19),y:450,vx:right?-5:5,vy:100})
    Object.assign(m.field.pads[0],{x:x(36),y:505})
    Object.assign(m.field.pads[1],{x:x(40),y:395})
    const both=[{x:x(36),y:490},{x:x(40),y:394}]
    run(m,240,both)
    assert.equal(m.phase,'play')
    run(m,480,both)
    assert.equal(m.phase,'ready')
    assert.deepEqual(m.score,[0,0])
    until(m,'play')
    assert.ok(m.field.puck.vy)
  }
})
