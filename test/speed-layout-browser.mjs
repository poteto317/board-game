// node --experimental-strip-types test/speed-layout-browser.mjs [webkit]
import assert from 'node:assert/strict'
import {fixture,button,choice,speed,screenshot,wk} from './speed-browser-tools.mjs'
const f=await fixture()
const sizes=[[414,828],[390,844],[320,568],[844,390],[600,540],[1280,800],[568,320],[375,667],[740,616],[320,480],[480,320],[360,640],[768,1024],[1440,900],[667,375]]
async function inspect(page,duo){
  const failures=[]
  for(const [width,height] of sizes){
    const label=(duo?'duo':'lesson')+'-'+width+'x'+height+(wk?'-wk':'')
    await page.setViewportSize({width,height})
    // After a large orientation change Chromium may expose the new screen
    // size before the dynamic viewport units have updated.
    await page.waitForFunction(([w,h])=>{
      const game=document.querySelector('.sp-game')
      return innerWidth===w&&innerHeight===h&&game?.offsetWidth===w&&game.offsetHeight===h
    },[width,height])
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
    await screenshot(page,label)
    const bad=await page.evaluate(duo=>{
      const bad=[]
      const each=sel=>Array.from(document.querySelectorAll(sel))
      if(!duo&&innerWidth<innerHeight&&CSS.supports('text-wrap','balance')){
        // On phones the last few kana once dropped onto a line on their own.
        const copy=document.querySelector('.sp-instructions p')
        const last=document.createRange()
        last.selectNodeContents(copy)
        const lines=[...last.getClientRects()].filter(r=>r.width)
        const end=lines.at(-1)
        const lastWidth=lines.filter(r=>Math.abs(r.bottom-end.bottom)<4).reduce((w,r)=>w+r.width,0)
        if(lastWidth<3*parseFloat(getComputedStyle(copy).fontSize))bad.push('short final line')
      }
      const controls=each('.sp-field button')
      const visible=el=>el.getBoundingClientRect().height>0
      for(const el of each('.sp-slot,.sp-card,.sp-line,.sp-back,.sp-stock,.sp-pile,.sp-advance,.sp-instructions,.sp-owner,.sp-total,.sp-game>.modal-panel>.modal-head')){
        const {x,y,width:w,height:h}=el.getBoundingClientRect()
        if(!visible(el)&&!duo)continue
        if(x<-.5||y<-.5||x+w>innerWidth+.5||y+h>innerHeight+.5)bad.push('clipped '+el.className+' '+[x,y,w,h].map(Math.round).join(','))
      }
      for(const el of controls){
        if(!el.getAttribute('aria-label'))bad.push('name')
        const b=el.getBoundingClientRect()
        if(b.width<38||b.height<32)bad.push('small '+el.className+' '+b.width+'x'+b.height)
        const hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)
        if(!el.contains(hit))bad.push('occluded '+el.className)
      }
      const rect=q=>document.querySelector(q).getBoundingClientRect()
      const p=rect('.sp-pile'),low=rect('.near .sp-card'),high=rect('.far .sp-card')
      const gap=Math.min(high.height?p.y-high.bottom:Infinity,low.y-p.bottom)
      if(gap<Math.max(12,low.height*.065+9))bad.push('gap '+Math.round(gap)+' at '+Math.round(low.height))
      if(controls.length!==(duo?12:6))bad.push('controls '+controls.length)
      if(each('.sp-field [aria-pressed=true]').length)bad.push('auto selection')
      return bad
    },duo)
    if(bad.length)failures.push([label,...bad])
  }
  return failures
}
try{
  const p=await f.device()
  await speed(p).click()
  await button(p.locator('dialog[open]'),'チュートリアル').click()
  const issues=await inspect(p,false)
  await button(p,'戻る').click()
  await choice(p,'1台で遊ぶ').click()
  await button(p,'試合開始').click()
  await p.locator('.sp-field').waitFor()
  issues.push(...await inspect(p,true))
  console.log(JSON.stringify(issues))
  assert.deepEqual(issues,[])
  console.log(sizes.length+' sizes × 2 modes OK')
}finally{await f.close()}
