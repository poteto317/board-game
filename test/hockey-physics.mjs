import test from 'node:test'
import assert from 'node:assert/strict'
import {field,integrate} from '../lib/hockey/physics.ts'

const still=[null,null],speeds=[1600,1600]
function shot(x,y,vx,vy){
  const f=field()
  Object.assign(f.puck,{x,y,vx,vy})
  return f
}
test('ゴールはパック全体が通過してから反対側に1点',()=>{
  for(const side of [0,1]){
    const f=shot(260,side?911:-11,0,side?1200:-1200)
    assert.equal(integrate(f,still,speeds),undefined)
    assert.equal(integrate(f,still,speeds),side)
  }
})
test('端の壁、丸いポスト、ぎりぎり通るコースを左右上下で区別する',()=>{
  for(const right of [false,true])for(const bottom of [false,true]){
    const x=right?364:156,y=bottom?900:0,s=bottom?-1:1,d=right?-1:1
    for(const offset of [-12,9,21]){
      const f=shot(x+d*offset,y+28*s,0,-1450*s)
      let score
      for(let n=0;n<18&&score===undefined;n++)score=integrate(f,still,speeds)
      if(offset===21)assert.equal(score,bottom?1:0)
      else{
        assert.equal(score,undefined)
        assert.ok(s*f.puck.vy>0)
        if(offset>0)assert.ok(f.puck.vx*d>0)
        else assert.equal(f.puck.vx,0)
      }
    }
  }
})
test('高速の横反射は台内を保ち、離れる衝突には再加速しない',()=>{
  for(const sign of [1,-1]){
    const f=shot(sign===1?500:20,360,1450*sign,0)
    const hits=[]
    integrate(f,still,speeds,(...v)=>hits.push(v))
    assert.ok(f.puck.x>=19&&f.puck.x<=501)
    assert.ok(f.puck.vx*sign<0)
    assert.equal(hits.length,1)
    integrate(f,still,speeds,(...v)=>hits.push(v))
    assert.equal(hits.length,1)
  }
  const f=field()
  Object.assign(f.puck,{x:260,y:f.pads[0].y-53,vx:0,vy:-100})
  integrate(f,still,speeds,()=>assert.fail('既に離れている'))
  assert.ok(f.puck.vy<0&&f.puck.vy>=-100)
})
test('両陣で相対速度と当てる面を反映。最高速度でもマレットを抜けない',()=>{
  for(const side of [0,1]){
    const f=field(),pad=f.pads[side],s=side?1:-1
    Object.assign(f.puck,{x:pad.x+12,y:pad.y+s*58,vx:0,vy:-s*1450})
    const targets=[null,null]
    targets[side]={x:pad.x,y:450}
    integrate(f,targets,speeds)
    assert.ok(f.puck.vx>0&&s*f.puck.vy>0)
    assert.ok(Math.hypot(f.puck.vx,f.puck.vy)<=1450.00001)
    assert.ok(Math.hypot(f.puck.x-pad.x,f.puck.y-pad.y)>=54.999)
  }
})
test('押し込んでも外へ出ず、同じ面から2人とも中央線を越えない',()=>{
  const f=shot(19,690,0,0)
  Object.assign(f.pads[0],{x:76,y:690})
  for(let i=0;i<480;i++){
    integrate(f,[{x:-100,y:690},{x:720,y:700}],speeds)
    assert.ok(f.puck.x>=19&&f.puck.x<=501)
    assert.ok(f.pads[0].x>=36&&f.pads[1].x<=484)
    assert.ok(f.pads[0].y>=486&&f.pads[1].y<=414)
  }
  assert.ok(Math.hypot(f.pads[0].x-f.puck.x,f.pads[0].y-f.puck.y)>=54.99)
})
test('無人の教材では動いていない赤も当たり判定から外れる',()=>{
  const f=shot(260,420,0,-900)
  f.solo=true
  let score
  for(let i=0;i<220&&score===undefined;i++)score=integrate(f,still,speeds)
  assert.equal(score,0)
})
test('試合中の激しい反復でもポストやマレットから盤外へ抜けない',()=>{
  let f=field(),seed=381
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  let targets=still
  for(let i=0;i<60000;i++){
    if(i%45===0)targets=f.pads.map(()=>({x:rand()*800-150,y:rand()*1300-200}))
    if(i%520===0){f.puck.vx=rand()*1500-750;f.puck.vy=rand()*2400-1200}
    const goal=integrate(f,targets,speeds)
    const {x,y,vx,vy}=f.puck
    assert.ok(x>=19&&x<=501&&Math.hypot(vx,vy)<=1450.00001)
    if(y<0||y>900)assert.ok(x>156&&x<364)
    if(goal===undefined)assert.ok(y>=-19&&y<=919)
    else f=field()
  }
})
test('速い斜め弾がポスト裏へ到達する瞬間にゴールを取り消さない',()=>{
  for(const right of [false,true])for(const side of [0,1]){
    const goal=side?900:0,sign=side?-1:1
    const f=shot(right?243:277,goal+32*sign,right?1330:-1330,-sign*Math.sqrt(1450**2-1330**2))
    for(let n=0;n<21;n++)assert.equal(integrate(f,still,speeds),undefined)
    assert.equal(integrate(f,still,speeds),side)
    assert.ok((f.puck.y-goal)*sign<=-19)
    assert.ok(Math.abs(f.puck.x-260)<104)
  }
})
test('ポストの裏に当たった球は裏側で跳ね返り、手前の壁に飛ばない',()=>{
  for(const right of [false,true])for(const side of [0,1]){
    const goal=side?900:0,sign=side?-1:1
    const f=shot(right?358.2:161.8,goal-18.15*sign,right?1400:-1400,-sign*10)
    const before={...f.puck}
    assert.equal(integrate(f,still,speeds),undefined)
    assert.ok(Math.hypot(f.puck.x-before.x,f.puck.y-before.y)<7)
    assert.ok(f.puck.vy*sign<0)
    assert.ok(Math.abs(f.puck.x-260)<104)
    assert.equal(integrate(f,still,speeds),side)
  }
})

test('中央で両側から押してもパックがめり込まず、斜めなら少しずつ抜ける',()=>{
  const center={x:260,y:450}
  for(const vx of [0,40,-40])for(const vy of [-30,30]){
    const f=shot(260,450,vx,vy),hits=[]
    f.pads[0].y=508;f.pads[1].y=392
    for(let i=0;i<40;i++){
      const {x,y}=f.puck
      assert.equal(integrate(f,[center,center],speeds,(...args)=>hits.push(args)),undefined)
      for(const pad of f.pads)assert.ok(Math.hypot(f.puck.x-pad.x,f.puck.y-pad.y)>=54.999)
      assert.ok(Math.hypot(x-f.puck.x,y-f.puck.y)<7)
      assert.ok(f.pads[0].y>=486&&f.pads[1].y<=414)
    }
    if(vx)assert.ok((f.puck.x-260)*Math.sign(vx)>42)
    else{
      assert.equal(f.puck.y,450)
      assert.ok(hits.length>0&&hits.length<=2,'挟んだままなら打撃音を連打しない')
    }
  }
})

test('壁ぎわで斜めに当てても両方の円が重ならない',()=>{
  for(const side of [0,1]){
    const sign=side?-1:1
    const f=shot(260+sign*240,441,sign*234,1430)
    Object.assign(f.pads[0],{x:260+sign*208,y:486})
    const hits=[]
    integrate(f,[{x:260+sign*209,y:450},null],speeds,(_x,_y,_v,kind)=>hits.push(kind))
    assert.deepEqual(hits,['pad','rail'])
    // After both impacts the puck can already be on its way back.
    assert.ok(Math.abs(f.puck.x-260)<=241&&f.puck.vx*sign<0)
    const dx=(f.pads[0].x-260)*sign
    assert.ok(dx>=208&&dx<=209)
    assert.ok(Math.hypot(f.puck.x-f.pads[0].x,f.puck.y-f.pads[0].y)>=54.999999)
  }
})

test('自陣の限界で壁へ寄せても移動範囲を守り、重なりを次の刻みに持ち越さない',()=>{
  for(const sx of [1,-1])for(const sy of [1,-1]){
    const x=n=>sx===1?n:520-n,y=n=>sy===1?n:900-n
    const f=shot(x(20),y(511),-1400*sx,340*sy)
    const a=sy===1?0:1,pad=f.pads[a],input=[null,null]
    Object.assign(pad,{x:x(69),y:y(486)})
    input[a]={x:x(36),y:y(486)}
    for(let i=0;i<18;i++){
      const old=pad.x
      integrate(f,input,speeds)
      assert.equal(pad.y,y(486))
      assert.ok((old-pad.x)*sx>=-1e-8&&Math.abs(old-pad.x)<=1600/240+1e-8)
      assert.ok(Math.hypot(pad.x-f.puck.x,pad.y-f.puck.y)>=54.999999)
      assert.ok(Math.abs((pad.x-old)*240-pad.vx)<1e-7)
    }
  }
})

test('壁際で挟んでも止めたマレットを動かさず、指示の範囲内で接触を解く',()=>{
  for(const sx of [1,-1])for(const sy of [1,-1])for(const moving of [false,true]){
    const x=n=>sx===1?n:520-n,y=n=>sy===1?n:900-n
    const f=shot(x(19),y(432),1400*sx,100*sy)
    const a=sy===1?0:1
    Object.assign(f.pads[a],{x:x(36),y:y(486)})
    Object.assign(f.pads[1-a],{x:x(71),y:y(414)})
    const input=moving?[{x:x(36),y:450},{x:x(36),y:450}]:still
    for(let i=0;i<24;i++){
      const old=f.pads.map(p=>({...p}))
      integrate(f,input,speeds)
      for(const [j,pad] of f.pads.entries()){
        const dx=pad.x-old[j].x,dy=pad.y-old[j].y
        assert.ok(Math.hypot(dx,dy)<=(moving?1600/240:0)+1e-7)
        assert.ok(Math.hypot(pad.vx/240-dx,pad.vy/240-dy)<1e-7)
        assert.ok(Math.hypot(pad.x-f.puck.x,pad.y-f.puck.y)>=54.999999)
      }
      assert.ok(f.puck.x>=19&&f.puck.x<=501)
    }
  }
})

test('壁での反射後にもう片方が近づいても両方との距離を保つ',()=>{
  for(const sy of [1,-1]){
    const y=n=>sy===1?n:900-n
    const f=shot(19,y(457.45),12,192*sy),a=sy===1?0:1
    Object.assign(f.pads[a],{x:66.1,y:y(486)})
    Object.assign(f.pads[1-a],{x:36,y:y(405.1)})
    const input=[null,null]
    input[1-a]={x:36,y:450}
    for(let i=0;i<90;i++){
      integrate(f,input,[120,120])
      for(const pad of f.pads)assert.ok(Math.hypot(pad.x-f.puck.x,pad.y-f.puck.y)>=54.999999)
    }
  }
})

test('異なる速さで押し合うときも、浅くかすめる軌道の途中で両側の距離を保つ',()=>{
  let seed=19803
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let trial=0;trial<1200;trial++){
    const wall=[19,501,260][trial%3]
    const x=[36,484,260][trial%3]
    const f=shot(wall,450,random()*380-190,random()*400-200)
    const goals=f.pads.map(()=>x+60*(random()-.5))
    const limits=[trial%2?1600:380,trial%3?1600:120]
    Object.assign(f.pads[0],{x,y:510})
    Object.assign(f.pads[1],{x,y:390})
    for(let tick=1;tick<=95;tick++){
      const targets=goals.map((goal,i)=>({x:goal+Math.sin(tick*(i+1)/8)*5,y:450}))
      if(trial%5===0)targets[trial%2]=null
      const before=f.pads.map(p=>({...p}))
      integrate(f,targets,limits)
      for(const [i,pad] of f.pads.entries()){
        const distance=Math.hypot(pad.x-before[i].x,pad.y-before[i].y)
        assert.ok(distance<=(targets[i]?limits[i]/240:0)+1e-6)
        assert.ok(Math.hypot(pad.x-f.puck.x,pad.y-f.puck.y)>=54.999999,'trial '+trial+' step '+tick)
      }
      if(Math.abs(f.puck.y-450)>70)break
    }
  }
})
