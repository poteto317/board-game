import {memberBook} from './member-book.mjs'
import assert from 'node:assert/strict'
import {records,history} from './drill-fixtures.mjs'
import {chromium,webkit,devices} from 'playwright-core'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
await memberBook(p)
p.setDefaultTimeout(base.startsWith("https:")?25000:10000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>{try{await r.fulfill({response:await r.fetch({maxRetries:2})})}catch{await r.abort().catch(()=>{})}})
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack&&document.querySelector('.drill-open'))
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await loaded()}
const seed=async rows=>{
  await p.evaluate(rows=>{for(const r of rows)testBook.setItem('banbiyori-result-v1-'+r.id,JSON.stringify(r))},rows)
  await reload()
}
const back=async()=>{assert.ok(await p.evaluate(()=>window.banbiyoriBack()))}
const shots=process.argv.includes('shots')
const shot=async name=>{if(shots){await p.waitForTimeout(250);await p.screenshot({path:'work/drill-'+name+'.png'})}}
const start=async()=>{
  await p.goto(base,{waitUntil:'domcontentloaded'});await loaded()
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    assert.ok(await p.evaluate(async()=>!!(await caches.match('/review-v1.js'))))
    if(local)await local.disconnect()
    else await p.context().setOffline(true)
    await reload()
  }
}

const issues=[]
const measure=async(name,width=390,height=844)=>{
  await p.setViewportSize({width,height})
  await p.waitForTimeout(240)
  const metrics=await p.evaluate(()=>{
    const el=[...document.querySelectorAll('dialog[open]')].at(-1)??document.documentElement
    const dims=el.querySelector('.board-frame')?.getBoundingClientRect()
    const problem=[...el.querySelectorAll('button:not(.cell),.lobby-heading,.drill-pack,.drill-view,.board-frame,.tray,.drill-explain,.drill-meta,.drill-scenes')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className)
    return {w:Math.round(dims?.width??0),extra:el.scrollHeight-el.clientHeight,horiz:el.scrollWidth-el.clientWidth,skew:dims?Math.abs(dims.width-dims.height):0,problem}
  })
  const failed=metrics.problem.length||metrics.horiz>2||metrics.skew>2||metrics.w&&metrics.w<206
  if(failed)issues.push({name,width,...metrics})
  console.log(name+' '+width+' '+metrics.w+'px scroll +'+metrics.extra,failed?JSON.stringify(metrics):'')
  await shot(name+'-'+width)
}
try{
  await start()
  await seed([...records,history('go',[1,0,33,30],19)])
  for(const w of [320,360,390,430,520,744,1366])await measure('home',w,w>700?900:844)
  await click('.drill-open')
  await $('.drill-start').waitFor()
  await measure('library',1280,840)
  await measure('library',320,640)
  await measure('library')
  for(const kind of ['reversi','shogi','go','chess','gomoku']){
    await click('.drill-library .result-game.'+kind)
    await click('.drill-start')
    await $('.answering .cell').first().waitFor()
    await measure(kind)
    if(kind==='shogi'||kind==='go'){
      await measure(kind,320,640)
      await measure(kind,844,390)
      await measure(kind,1366,790)
    }
    await click('.drill-reveal')
    await measure(kind+'-answer')
    if(kind==='shogi'||kind==='go'||kind==='reversi'){
      await measure(kind+'-answer',320,640)
      await measure(kind+'-answer',844,390)
      await measure(kind+'-answer',1366,790)
    }
    await back()
    await p.setViewportSize({width:390,height:844})
  }
  assert.deepEqual(issues,[])
  assert.deepEqual(errors,[]);assert.deepEqual(api,[])
  console.log('Layout PASS')
}finally{await local?.disconnect();await browser.close()}
