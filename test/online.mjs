import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const url=process.argv[2]||'http://127.0.0.1:8820/'
const hosted=url.startsWith('https:')
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
async function getPage(width,height){
  const ctx=await browser.newContext({viewport:{width,height},locale:'ja-JP',hasTouch:true,isMobile:true})
  const page=await ctx.newPage()
  page.setDefaultTimeout(hosted?26000:13000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('response',async r=>{
    if(r.url().includes('/api/room')&&r.status()!==200)console.log('API',r.status(),(await r.text().catch(()=>'?')).slice(0,130))
  })
  return page
}
async function capture(p,name){await p.screenshot({path:'work/'+(hosted?'live-':'local-')+name+'.png',fullPage:true})}
const [host,guest]=await Promise.all([getPage(412,900),getPage(385,820)])
const waitText=(p,text)=>p.getByText(text,{exact:true}).first().waitFor({state:'visible'})
const btn=(p,name)=>p.getByRole('button',{name,exact:true})
async function cache(p){
  return p.evaluate(async()=>await Promise.race([
    navigator.serviceWorker.ready.then(async()=>({ready:true,files:await caches.keys(),shell:!!(await caches.match('/offline.html'))})),
    new Promise(ok=>setTimeout(()=>ok({ready:false}),9000))]))
}
try{
  for(const [kind,moves] of Object.entries({reversi:[[19],[18],[17],[9]],chess:[[53,45],[12,28],[54,38],[3,39]],gomoku:[[112],[127],[111],[126],[113],[128],[114],[129],[110]]})){
    console.log('starting '+kind)
    await host.goto(url,{waitUntil:'domcontentloaded'})
    await host.waitForFunction(()=>!!window.banbiyoriBack)
    await host.locator('.game-card.'+kind).click()
    await host.locator('.mode.online').click()
    await host.locator('.room-code b').waitFor()
    const code=await host.locator('.room-code b').innerText()
    assert.match(code,/^\d{6}$/)
    assert.equal(new URL(host.url()).searchParams.get('room'),code)
    await host.locator('.qr').waitFor()
    await capture(host,'waiting')
    if(kind==='reversi'){
      await guest.goto(url,{waitUntil:'domcontentloaded'})
      // Input should accept the first keystroke even on a fresh, unhydrated page.
      await guest.locator('.join-form input').fill(code.replace(/\d/g,s=>String.fromCharCode(s.charCodeAt(0)+65248)))
      assert.equal(await guest.locator('.join-form input').inputValue(),code)
      await guest.locator('.join-form button').click()
    }else{
      await guest.goto(host.url(),{waitUntil:'domcontentloaded'})
      await guest.locator('dialog[open] .join-form button').click()
    }
    await Promise.all([waitText(host,'あなたの番'),waitText(guest,'相手の番')])
    if(kind==='chess')assert.equal(await guest.locator('.cell').first().getAttribute('data-idx'),'63')
    for(const [idx,arr] of moves.entries()){
      const p=idx%2?guest:host
      await waitText(p,'あなたの番')
      for(const i of arr)await p.locator('[data-idx="'+i+'"].enabled').click()
      await Promise.all([host,guest].map(page=>waitText(page,(idx+1)+'手')))
      if(kind==='reversi'&&idx===1){
        await guest.locator('.brand').click()
        await guest.locator('dialog .primary').click()
        await guest.locator('.resumes button').click()
        await waitText(guest,'2手')
        console.log('guest resumed within the same document')
      }
    }
    if(kind==='reversi'){
      await btn(guest,'投了').click()
      await btn(guest,'投了する').click()
    }
    const winner=kind==='chess'?guest:host,loser=winner===host?guest:host
    await Promise.all([waitText(winner,'あなたの勝ち'),waitText(loser,'相手の勝ち')])
    await capture(winner,'win-'+kind)
    await host.locator('.match-actions button.primary').click()
    await waitText(guest,'相手が再戦を希望しています。')
    await guest.locator('.match-actions button.primary').click()
    await Promise.all([waitText(guest,'あなたの番'),waitText(host,'相手の番')])
    console.log(kind+' PASS sync, outcome, rematch with colours swapped')
  }
  await guest.reload({waitUntil:'domcontentloaded'})
  await guest.locator('dialog .join-form').waitFor()
  assert.equal(await guest.locator('.resumes button,.match').count(),0)
  const status=await cache(host)
  console.log('PWA',status)
  assert.equal(status.shell,true)
  await host.goto(url,{waitUntil:'networkidle'})
  await host.context().setOffline(true)
  await host.reload({waitUntil:'domcontentloaded'})
  await host.locator('.game-card.gomoku').click()
  await host.locator('.mode:not(.online)').click()
  await host.locator('[data-idx="112"]').click()
  await waitText(host,'1手')
  await btn(host,'一手戻す').click()
  await waitText(host,'0手')
  console.log('offline shell and local moves PASS')
  assert.deepEqual(errors,[])
}catch(e){
  for(const [i,p] of [host,guest].entries()){
    console.log(i,'page',new URL(p.url()).pathname,(await p.locator('body').innerText({timeout:1000}).catch(()=>'-')).slice(0,380))
    await capture(p,'fail-'+i).catch(()=>{})
  }
  console.log('errors',errors.slice(0,4))
  throw e
}finally{await browser.close()}
