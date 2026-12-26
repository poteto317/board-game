import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const url=process.argv[2]||'http://127.0.0.1:8820/'
const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'ja-JP',isMobile:true,hasTouch:true})
const page=await ctx.newPage()
page.setDefaultTimeout(15000)
page.on('pageerror',e=>console.error('page',e.message))
try {
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>navigator.serviceWorker.controller!=null)
  await page.waitForFunction(()=>typeof window.banbiyoriBack==='function')
  console.log('registered',await page.evaluate(()=>caches.keys()))
  for(const offline of [false,true]){
    await ctx.setOffline(offline)
    const r=await page.reload({waitUntil:'domcontentloaded'})
    console.log('offline',offline,'via worker',r.fromServiceWorker())
    await page.locator('input[name=code]:enabled').waitFor()
    await page.waitForFunction(()=>[...document.images].every(img=>img.complete&&img.naturalWidth>0))
    assert.equal(await page.locator('.game-card').count(),5)
    await page.locator('.game-card.chess').click()
    await page.locator('.mode:not(.online)').click()
    for(const i of [52,36])await page.locator('[data-idx="'+i+'"]').click()
    await page.getByText('1手',{exact:true}).waitFor()
    await page.getByText('一手戻す',{exact:true}).click()
    await page.getByText('0手',{exact:true}).waitFor()
    assert(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth))
    for(const [kind,first] of [['go',[40]],['shogi',[56,47]]]){
      await page.getByRole('button',{name:'ホーム',exact:true}).click()
      await page.locator('dialog .primary').click()
      await page.locator('.game-card.'+kind).click()
      await page.locator('.mode:not(.online)').click()
      for(const i of first)await page.locator('[data-idx="'+i+'"]').click()
      await page.getByText('1手',{exact:true}).waitFor()
    }
  }
  console.log('app shell images & game logic online / offline PASS')
}finally{await browser.close()}

