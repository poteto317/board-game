import assert from 'node:assert/strict'
import {browser,memberDevice,device,errors,button,has,wk} from './mahjong-browser-tools.mjs'
import {initial,freeze,tick,ui} from './hockey-play.mjs'
import {recording,leaveGuard} from './hockey-film-fixture.mjs'
import {timeline} from '../lib/hockey/timeline.ts'
import {analyze} from '../lib/hockey/analysis.ts'

const main=recording({position:(f,j,i)=>{
  if(i===3||i===4)leaveGuard(f,j,i===3?30:21)
}})
const detail=timeline(main.data,0)
const scenes=analyze(detail)
const {goals,tick:duration}=main
const row=(n,level='hard',blue=5,red=3)=>({id:String(n).repeat(32),at:Date.UTC(2026,2,1,12,n),level,blue,red})
const rows=[row(4),row(3,'normal'),row(2,'easy'),row(1,'normal',5,0)]
const archive=(result,data)=>JSON.stringify({v:1,result,side:0,data})
const dialog=p=>p.locator('dialog.hk-replay[open]')
const bar=p=>dialog(p).getByRole('slider',{name:'再生位置'})
const at=async p=>Number(await bar(p).inputValue())
const push=(p,label)=>button(dialog(p),label).click()
const history=p=>p.locator('.past-game.hockey')
const open=(p,action='リプレイ',i=0)=>button(history(p).nth(i),action).click()
const close=p=>push(p,'閉じる')

async function seed(p){
  await p.evaluate(({rows,details})=>{
    for(const [i,r] of rows.entries()){
      testBook.setItem('banbiyori-hockey-v1-'+r.id,JSON.stringify(r))
      if(details[i])testBook.setItem('banbiyori-hk-film-v1-'+r.id,details[i])
    }
  },{rows,details:[archive(rows[0],main.data),null,'damaged',archive(rows[3],recording({points:[0,0,0,0,0],step:4}).data)]})
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.player-button.personal').first().waitFor()
  await p.evaluate(()=>{
    const send=window.fetch.bind(window)
    window.filmRequests=[]
    window.fetch=async(input,options)=>{
      if(options?.body&&new URL(input,location.href).pathname==='/api/player'){
        const cmd=JSON.parse(options.body)
        if(cmd.op==='hockeyFilm'){
          filmRequests.push(cmd.id)
          if(window.filmFail)return new Response(null,{status:window.filmFail})
          if(window.filmDelay)await new Promise(resolve=>{window.finishFilm=resolve})
        }
      }
      return send(input,options)
    }
  })
}

async function capture(p,tag){
  if(has('images'))await p.screenshot({animations:'disabled',path:'work/rewind-'+initial[0]+(wk?'-wk':'')+'-'+tag+'.png'})
}
async function fit(p,tag){
  await tick(p,50)
  await capture(p,tag)
  const check=await dialog(p).evaluate(d=>{
    const c=d.querySelector('canvas'),b=c.getBoundingClientRect()
    const r=d.querySelector('input[type=range]').getBoundingClientRect()
    return {w:innerWidth,h:innerHeight,width:b.width,visible:[r,b].every(x=>x.y>=-1&&x.right<=innerWidth+1&&x.bottom<=innerHeight+1&&x.x>=-1),
      overflow:d.scrollWidth-d.clientWidth,alpha:c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]}
  })
  assert.ok(check.visible&&check.width>=100&&check.overflow<3&&check.alpha===255,tag+' '+JSON.stringify(check))
}
async function score(p,values){
  const actual=await dialog(p).locator('.hk-tally b').allTextContents()
  assert.deepEqual(actual,values.map(String))
}
async function controls(p){
  await fit(p,'start')
  assert.equal(await at(p),0)
  await score(p,[0,0])
  const range=bar(p)
  await push(p,'最初の失点を見る')
  assert.equal(await at(p),scenes[1].start)
  await range.press('Home')
  assert.equal(Number(await range.getAttribute('max')),duration)
  assert.equal(await range.getAttribute('step'),'1')
  await range.press('End')
  assert.equal(await at(p),duration)
  await score(p,[5,3])
  await range.press('ArrowLeft')
  assert.equal(await at(p),duration-1)
  await score(p,[4,3])
  await range.press('Home')
  assert.equal(await at(p),0)
  await range.press('ArrowRight')
  assert.equal(await at(p),1)
  await push(p,'5秒進む')
  assert.equal(await at(p),151)
  await push(p,'1コマ戻る')
  await push(p,'5秒戻る')
  assert.equal(await at(p),0)
  await push(p,'1コマ進む')
  assert.equal(await at(p),1)
  await range.press('Home')
  for(const speed of [.25,.5,1,2]){
    await push(p,speed+'倍')
    const start=await at(p)
    await push(p,'再生')
    await tick(p,1000)
    await push(p,'一時停止')
    assert.ok(Math.abs((await at(p))-start-speed*30)<=3,'speed '+speed)
  }
  await range.press('End')
  await push(p,'最初から再生')
  await tick(p,500)
  assert.ok(await at(p)<36)
  const box=await range.boundingBox()
  const xy=f=>[box.x+10+(box.width-20)*f,box.y+box.height/2]
  await p.mouse.move(...xy(.78))
  await p.mouse.down()
  for(const part of [.53,.86,.14,.387]){
    await p.mouse.move(...xy(part),{steps:4})
    await tick(p,120)
    const actual=await at(p)
    assert.ok(Math.abs(actual-duration*part)<6,part+' → '+actual)
    assert.ok(await button(dialog(p),'再生').isVisible())
    const frame=detail.frames.findLast(f=>f.tick<=actual)
    await score(p,frame.score)
  }
  await p.mouse.up()
  const chosen=await at(p)
  await tick(p,500)
  assert.equal(await at(p),chosen)
  assert.equal(await button(dialog(p),'2倍').getAttribute('aria-pressed'),'true')
  await push(p,'再生')
  await tick(p,600)
  assert.ok(Math.abs((await at(p))-chosen-36)<=3)
  if(initial[0]<700){
    await p.touchscreen.tap(...xy(.26))
    assert.ok(Math.abs((await at(p))-duration*.26)<6)
  }else await push(p,'一時停止')
  await push(p,'再生')
  const hidden=await at(p)
  await p.evaluate(()=>{
    Object.defineProperty(document,'hidden',{value:true,configurable:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await tick(p,120)
  assert.equal(await bar(p).count(),0,'private controls hidden during session check')
  await p.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await tick(p,1200)
  assert.equal(await at(p),hidden)
  await push(p,'再生')
  const [width,height]=initial
  await p.setViewportSize({width:height,height:width})
  await tick(p,150)
  const rotated=await at(p)
  await tick(p,620)
  assert.equal(await at(p),rotated)
  await fit(p,'rotated')
  await p.setViewportSize({width,height})
  await tick(p,90)
  await range.press('End')
  await push(p,'5秒戻る')
  assert.equal(await at(p),duration-150)
  await push(p,'再生')
  await close(p)
  await tick(p,550)
  assert.equal(await dialog(p).count(),0)
  assert.equal(await history(p).count(),4)
}

async function coaching(p){
  await open(p,'動きの分析')
  await bar(p).waitFor()
  assert.equal(await at(p),scenes[1].start)
  await score(p,[1,0])
  await fit(p,'coach')
  assert.match(await dialog(p).innerText(),/実際[\s\S]*左[\s\S]*改善例[\s\S]*右/)
  assert.equal(await dialog(p).locator('.hk-scene').count(),goals.length)
  const painted=async()=>dialog(p).locator('canvas').evaluate(c=>{
    const a=c.getContext('2d').getImageData(0,0,c.width,c.height).data
    let mint=0
    for(let i=0;i<a.length;i+=4)if(a[i]<152&&a[i+1]>215&&a[i+2]>120&&a[i+2]<214)mint++
    return mint
  })
  const lines=await painted()
  await push(p,'この場面を再生')
  await tick(p,3000)
  assert.equal(await at(p),goals[1])
  await score(p,[1,1])
  assert.ok(await button(dialog(p),'再生').isVisible())
  await push(p,'再生')
  await tick(p,220)
  assert.ok(await at(p)>goals[1])
  await push(p,'一時停止')
  await dialog(p).locator('.hk-scene').nth(1).click()
  await push(p,'この場面を再生')
  await tick(p,2400)
  await push(p,'図で確認')
  assert.equal(await at(p),scenes[1].start)
  await bar(p).press('Home')
  await tick(p,100)
  assert.ok(lines>await painted(),'coaching overlay cleared on seek')
  // Record the actual mint ring and arrowhead emitted by this canvas.
  const canvas=dialog(p).locator('canvas')
  await canvas.evaluate(el=>{
    const ctx=el.getContext('2d')
    const arc=ctx.arc.bind(ctx),close=ctx.closePath.bind(ctx)
    ctx.arc=(x,y,r,...rest)=>{
      if(ctx.strokeStyle==='#62ffb5'&&r===36)el.guard={x,y,arrow:false}
      return arc(x,y,r,...rest)
    }
    ctx.closePath=()=>{
      if(ctx.fillStyle==='#62ffb5'&&el.guard)el.guard.arrow=true
      return close()
    }
  })
  for(const i of [7,0,3,4]){
    await dialog(p).locator('.hk-scene').nth(i).click()
    assert.equal(await at(p),scenes[i].start)
    if(i===3||i===4){
      await tick(p,40)
      assert.deepEqual(await canvas.evaluate(el=>el.guard),{x:i===3?308:287,y:857,arrow:i===3})
    }
  }
  await p.keyboard.press('Escape')
  await dialog(p).waitFor({state:'detached'})
  assert.equal(await dialog(p).count(),0)
  assert.equal(await history(p).count(),4)
}

async function availability(p){
  await open(p,'リプレイ',2)
  await dialog(p).getByText(/再生できません/).waitFor()
  await close(p)
  await open(p,'動きの分析',3)
  await bar(p).waitFor()
  assert.match(await dialog(p).innerText(),/補間/)
  assert.match(await dialog(p).innerText(),/得点/)
  await bar(p).press('Home')
  await push(p,'最初の得点を見る')
  assert.ok(await at(p)>0)
  await close(p)
  await p.evaluate(()=>{window.filmFail=503})
  await open(p)
  await button(dialog(p),'再試行').waitFor()
  await p.evaluate(()=>{window.filmFail=0})
  await push(p,'再試行')
  await bar(p).waitFor()
  await close(p)
  await p.evaluate(()=>{window.filmDelay=true})
  await open(p)
  await dialog(p).getByText(/読み込み中/).waitFor()
  await close(p)
  await p.evaluate(()=>{window.filmDelay=false})
  await open(p,'リプレイ',3)
  await bar(p).waitFor()
  await p.evaluate(()=>window.finishFilm())
  await tick(p,100)
  assert.match(await dialog(p).innerText(),/補間/)
  await close(p)
  await p.locator('.result-game.hockey').click()
  const filter=ui(p).getByRole('combobox',{name:'履歴の強さ'})
  await filter.selectOption('hard')
  await open(p)
  await bar(p).waitFor()
  await close(p)
  assert.equal(await filter.inputValue(),'hard')
  assert.equal(await history(p).count(),1)
  assert.equal(await p.evaluate(()=>Object.keys(testBook).length),7)
  await p.evaluate(()=>{window.filmFail=403})
  await open(p)
  await tick(p,150)
  assert.equal(await bar(p).count(),0)
}

try{
  const guest=await device(...initial)
  await guest.locator('.results-open').first().click()
  await guest.locator('.guest-results').waitFor()
  assert.equal(await history(guest).count(),0)
  await guest.close()
  const p=await memberDevice(...initial)
  await seed(p)
  await freeze(p)
  await p.locator('.results-open').first().click()
  await p.locator('.result-book').waitFor()
  await tick(p,240)
  await history(p).first().waitFor()
  assert.equal(await history(p).count(),4)
  assert.match(await history(p).nth(1).innerText(),/リプレイなし/)
  assert.deepEqual(await p.evaluate(()=>window.filmRequests),[])
  await open(p)
  await bar(p).waitFor()
  assert.deepEqual(await p.evaluate(()=>window.filmRequests),[rows[0].id])
  await controls(p)
  await coaching(p)
  await availability(p)
  assert.deepEqual(errors,[])
  console.log('PASS hockey replay scrub, position, speed, end, scenes, privacy and recovery',initial,wk?'WebKit':'Chrome')
}finally{await browser.close()}
