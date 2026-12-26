import { chromium } from 'playwright-core'
import { strict as assert } from 'node:assert'
const url=process.argv[2]||'http://127.0.0.1:8820/'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1360,height:860},locale:'ja-JP'})
page.setDefaultTimeout(7500)
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,280))})
async function shot(name){
  await page.waitForTimeout(320)
  await page.screenshot({path:'work/'+name+'.png',fullPage:true})
  const layout=await page.evaluate(()=>({
    viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
    clipped:[...document.querySelectorAll('button,strong,p,input')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+3).map(e=>e.textContent).slice(0,3)
  }))
  console.log(name,JSON.stringify(layout))
  assert.equal(layout.document[0],layout.viewport[0])
}
try{
  await page.goto(url,{waitUntil:'domcontentloaded'})
  await page.waitForSelector('.game-card')
  await shot('desktop')
  for(const [width,height] of [[390,844],[320,640],[768,1024],[412,892]]){
    await page.setViewportSize({width,height})
    await shot('phone'+width)
  }
  for(const game of ['chess','gomoku','reversi']){
    await page.locator('.game-card.'+game).click()
    if(game==='chess')await shot('pick')
    await page.locator('button.mode:not(.online)').click()
    await shot('field-'+game)
    if(game==='chess'){
      await page.locator('[data-idx="52"]').click()
      await page.locator('[data-idx="36"]').click()
      await page.locator('[data-idx="12"]').click()
      await page.locator('[data-idx="28"]').click()
    }else if(game==='gomoku'){
      for(const i of [112,113,96,98,128,97,144,82,160])await page.locator('[data-idx="'+i+'"]').click()
    }else await page.locator('[data-idx="19"]').click()
    await shot('moved-'+game)
    await page.setViewportSize({width:1290,height:830})
    await shot('wide-'+game)
    await page.getByRole('button',{name:'ホーム',exact:true}).click()
    const confirm=page.locator('dialog[open] button.primary')
    if(await confirm.count())await confirm.click()
    await page.setViewportSize({width:412,height:892})
  }
  assert.deepEqual(errors,[])
}finally{
  console.log('page errors',errors)
  await browser.close()
}

