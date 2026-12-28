import assert from 'node:assert/strict'
import {button,has,bounds} from './mahjong-browser-tools.mjs'
export const initial=has('wide')?[1366,820]:has('narrow')?[320,584]:[390,844]
export const rink=p=>p.locator('.hk-arena')
export const ui=p=>p.locator('dialog[open]').last()
export const active=p=>rink(p).locator('canvas')
export const choose=(p,name)=>button(ui(p),name).click()
export async function capture(p,name){
  await bounds(p,'hk-'+name)
  if(has('images'))await p.screenshot({path:'work/hockey-'+name+'-'+initial[0]+'.png'})
}
export async function checkFit(p){
  const w=p.viewportSize().width,h=p.viewportSize().height
  const b=await active(p).boundingBox()
  assert.ok(b?.x>=0&&b.y>=0&&b.x+b.width<=w+1&&b.y+b.height<=h+1,JSON.stringify(b))
  assert.ok(Math.max(b.width,b.height)>=Math.min(w,h)*.68)
  assert.equal(Math.round(b.width/b.height*100),Math.round((w>h?956/576:576/956)*100))
  assert.ok(await button(ui(p),'一時停止').isVisible())
  // In WebKit dispatching the first frame and reading it back are asynchronous.
  const sample=()=>active(p).evaluate(el=>[...el.getContext('2d').getImageData(Math.floor(el.width/2),Math.floor(el.height*.3),1,1).data])
  let paint=await sample()
  for(let i=0;i<3&&paint[3]===0;i++){
    await tick(p,32)
    paint=await sample()
  }
  assert.ok(paint[3]===255&&paint[2]>30,JSON.stringify(paint))
}
export async function selectMode(p,name){
  await button(p,'エアホッケー').click()
  await ui(p).getByText(name,{exact:true}).click()
}
export async function begin(p,seed){
  // Repeat the same serves each run. The match captures the generator on creation.
  if(seed)await p.evaluate(x=>{
    window.originalRandom=Math.random
    Math.random=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296)
  },seed)
  await choose(p,'試合開始')
  if(seed)await p.evaluate(()=>{Math.random=window.originalRandom;delete window.originalRandom})
  await active(p).waitFor()
  await tick(p,50)
  await checkFit(p)
}
export async function shot(p,x,y,action='pointerdown',id=1){
  await active(p).evaluate((el,{x,y,action,id})=>{
    const b=el.getBoundingClientRect()
    const wide=b.width>b.height
    el.dispatchEvent(new PointerEvent(action,{pointerId:id,buttons:action==='pointerup'?0:1,
      pointerType:'touch',bubbles:true,cancelable:true,clientX:b.left+b.width*(wide?1-y:x),clientY:b.top+b.height*(wide?x:y)}))
  },{x,y,action,id})
}
export async function freeze(p){
  const now=Date.now()
  await p.clock.install({time:now})
  await p.clock.pauseAt(now+2000)
}
export const tick=(p,ms)=>p.clock.runFor(ms)
export async function finish(p){
  for(let seconds=0;seconds<320;seconds+=4){
    if(await rink(p).getAttribute('data-phase')==='over')return
    await tick(p,4000)
  }
  assert.fail('試合が終了しません')
}
export async function training(p){
  for(let i=0;i<3;i++){
    assert.match(await rink(p).locator('.hk-lesson').innerText(),new RegExp('練習 '+(i+1)+' / 3'))
    const at=i===0?[.12,.80]:[.50,.56]
    await shot(p,...at)
    await tick(p,185)
    await shot(p,...at,'pointerup')
    await tick(p,720)
    await capture(p,'practice-'+(i+1))
  }
  assert.equal(await rink(p).getAttribute('data-phase'),'over')
  assert.ok(await ui(p).getByText('練習クリア！',{exact:true}).isVisible())
}
export const scores=p=>rink(p).locator('header .hk-score b').allTextContents()
export async function positioned(p){
  const [blue,red]=await active(p).evaluate(el=>{
    const pixel=(x,y)=>{
      const wide=el.width>el.height
      return [...el.getContext('2d').getImageData(el.width*(wide?1-y:x),el.height*(wide?x:y),1,1).data]
    }
    return [pixel(.20,.71-48/956),pixel(.81,.26+48/956)]
  })
  assert.ok(blue[2]>200&&blue[1]>145&&blue[0]<210,JSON.stringify(blue))
  assert.ok(red[0]>205&&red[1]<220&&red[2]<205,JSON.stringify(red))
}
