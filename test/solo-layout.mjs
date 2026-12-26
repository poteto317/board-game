import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv[3]==='webkit'
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:1,locale:'ja-JP'})
p.setDefaultTimeout(12500)
const errors=[],clipped=[]
p.on('pageerror',e=>errors.push(e.message))
if(wk&&base.startsWith('https:'))await p.route(base+'**',async route=>route.fulfill({response:await route.fetch()}))
const click=selector=>p.locator(selector).first().click()
const shot=async(name,width=390,height=844)=>{
  await p.setViewportSize({width,height})
  await p.waitForTimeout(290)
  await p.screenshot({path:'work/'+(wk?'apple-':'solo-')+name+'.png',fullPage:true})
  const out=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight,
    [...document.querySelectorAll('dialog[open] button,dialog[open] small,.seat,.game-card,.meta,.match-heading,.match-actions button,.solo-shortcut,.modal-panel,.level')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.textContent.slice(0,25))])
  console.log(name,...out)
  assert.equal(out[0],width)
  if(out[2].length)clipped.push([name,out[2]])
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>window.banbiyoriBack&&[...document.images].every(img=>img.complete&&img.naturalWidth>0))
  if(!wk){
    await shot('desktop',1360,860)
    await shot('tablet',768,1024)
    await shot('small',320,640)
    await shot('phone',412,850)
  }
  await shot('home')
  await click('.solo-shortcut');await shot('list')
  await click('.solo-game.go');await shot('go-config')
  await click('.level.hard');await click('.side-picker button:last-child')
  await click('.sizes button:last-child')
  if(!wk)await shot('config-small',320,640)
  await shot('config')
  await click('.start-cpu')
  await p.getByText('あなたの番',{exact:true}).waitFor()
  await shot('go19')
  if(!wk){
    await shot('go19-small',320,640)
    await shot('go19-wide',1360,860)
    await p.setViewportSize({width:390,height:844})
  }
  await click('.pass');await p.locator('.consent').waitFor()
  await shot('go-review')
  if(!wk)await shot('go-review-small',320,640)
  await click('.consent');await shot('go-ended')
  await click('.match-actions .row .sub:last-child')
  await click('.game-card.shogi');await shot('pick')
  await click('.cpu-entry');await click('.level.easy');await shot('easy')
  await click('.side-picker button:last-child')
  await click('.start-cpu')
  await p.getByText('あなたの番',{exact:true}).waitFor()
  await shot('shogi')
  if(!wk)await shot('shogi-desktop',1360,860)
  await click('.match-actions .row .sub:last-child');await click('dialog .primary')
  await shot('saved')
  await click('.game-card.go');await shot('go-pick')
  assert.deepEqual(errors,[])
  assert.deepEqual(clipped,[])
  console.log('CPU selection, portrait, small and desktop layouts PASS')
}catch(e){
  console.log('body',await p.locator('body').innerText({timeout:500}).catch(()=>'-'),errors)
  await p.screenshot({path:'work/solo-fail-layout.png'}).catch(()=>{})
  throw e
}finally{await browser.close()}
