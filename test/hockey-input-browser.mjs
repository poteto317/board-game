// Exercise trusted events, including the browser's own pointer capture.
import assert from 'node:assert/strict'
import {browser,device,errors,button} from './mahjong-browser-tools.mjs'
import {ui,rink,active,selectMode,begin,freeze,tick,positioned,capture} from './hockey-play.mjs'

async function match(w,h){
  const p=await device(w,h)
  await selectMode(p,'1台で遊ぶ')
  await freeze(p)
  await begin(p,30)
  await tick(p,2480)
  return p
}

async function desktop(){
  const q=await match(1110,722)
  const sample=(x,y)=>active(q).evaluate((el,[x,y])=>
    [...el.getContext('2d').getImageData(x*el.width,y*el.height,1,1).data],[x,y])
  const box=await active(q).boundingBox()
  const move=(x,y)=>q.mouse.move(box.x+box.width*x,box.y+box.height*y)
  return {q,sample,move}
}

async function holdAcrossGoal(){
  const {q,sample,move}=await desktop()
  await move(152/956,.5)
  await q.mouse.down()
  await tick(q,4000)
  assert.equal(await rink(q).getAttribute('data-phase'),'goal')
  await q.keyboard.down('s')
  await move(.24,.32)
  await tick(q,2050)
  assert.equal(await rink(q).getAttribute('data-phase'),'play')
  await q.keyboard.up('s')
  await q.mouse.up()
  const blue=await sample(.24,.32),red=await sample(804/956,512/576)
  assert.deepEqual([blue[2]>210,red[0]>210],[true,true])
  await q.close()
}

async function primaryFirst(){
  const {q,sample,move}=await desktop()
  await move(.22,.68)
  await q.mouse.down()
  await tick(q,145)
  await q.mouse.down({button:'right'})
  await q.mouse.up()
  await move(.44,.12)
  await tick(q,170)
  assert.ok((await sample(.22,.68))[2]>210)
  await q.mouse.up({button:'right'})
  await move(.44,.33)
  await q.mouse.down()
  await tick(q,210)
  await q.mouse.up()
  assert.ok((await sample(.44,.33))[2]>210)
  await button(ui(q),'一時停止').click()
}

try{
  const p=await match(390,844)
  const b=await active(p).boundingBox()
  const session=await p.context().newCDPSession(p)
  const point=(id,x,y)=>({id,x:b.x+b.width*x,y:b.y+b.height*y})
  const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  // Keep both fingers down through the goal and the next serve.
  await send('touchStart',point(1,.5,852/956),point(2,.5,104/956))
  await tick(p,4000)
  assert.equal(await rink(p).getAttribute('data-phase'),'goal')
  await tick(p,1880)
  assert.equal(await rink(p).getAttribute('data-phase'),'play')
  await send('touchMove',point(1,.2,.71),point(2,.81,.26))
  await tick(p,200)
  await positioned(p)
  await capture(p,'multi')
  await send('touchEnd')
  await p.close()

  const {q,sample,move}=await desktop()
  assert.ok(await active(q).evaluate(el=>el===document.activeElement))
  await q.keyboard.down('ArrowUp')
  await q.keyboard.down('s')
  await tick(q,180)
  await q.keyboard.up('ArrowUp')
  await q.keyboard.up('s')
  assert.ok((await sample(152/956,.215))[2]>200)
  assert.ok((await sample(804/956,.785))[0]>200)
  await capture(q,'keyboard')
  await active(q).evaluate(el=>{
    window.keys=[]
    for(const name of ['keydown','keyup'])el.addEventListener(name,e=>{
      if(e.code==='ArrowUp')keys.push(e.defaultPrevented)
    })
  })
  await q.keyboard.press('Shift+ArrowUp')
  await q.keyboard.press('Control+ArrowUp')
  const keys=await q.evaluate(()=>window.keys)
  await move(.18,.3)
  await q.mouse.down()
  await q.mouse.down({button:'right'})
  await q.mouse.up({button:'right'})
  await move(.24,.48)
  await tick(q,200)
  const held=await sample(.24,.48)
  assert.deepEqual({blue:held[2]>210,keys},{blue:true,keys:[false,false,false,false]})
  await move(-.05,.68)
  await tick(q,260)
  assert.ok((await sample(64/956,.68))[2]>210)
  await q.mouse.up()
  await move(.44,.14)
  await tick(q,130)
  assert.ok((await sample(64/956,.68))[2]>210)
  await q.close()
  await primaryFirst()
  await holdAcrossGoal()
  assert.deepEqual(errors,[])
  console.log('OK Chromium touch, arrows and WASD, mouse capture')
}finally{await browser.close()}
