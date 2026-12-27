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
p.setDefaultTimeout(base.startsWith("https:")?50000:30000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>{try{await r.fulfill({response:await r.fetch({maxRetries:2})})}catch{await r.abort().catch(()=>{})}})
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack&&document.querySelector('.weakness-open'))
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await loaded()}
const seed=async rows=>{
  await p.evaluate(rows=>{for(const r of rows)testBook.setItem('banbiyori-result-v1-'+r.id,JSON.stringify(r))},rows)
  await reload()
}
const back=async()=>{assert.ok(await p.evaluate(()=>window.banbiyoriBack()))}
const shots=process.argv.includes('shots')
const shot=async name=>{if(shots){await p.waitForTimeout(250);await p.screenshot({path:'work/weak-'+name+'.png'})}}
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


const faults=[]
async function measure(name,width,height){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(260)
  const metrics=await p.evaluate(()=>{
    const root=[...document.querySelectorAll('dialog[open]')].at(-1)??document.documentElement
    const bad=[...root.querySelectorAll('button:not(.cell),.training,.theme-card,.theme-numbers,.theme-key,.weakness-link,.lobby-heading,.focus-theme,.drill-view,.drill-meta,select,summary')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className)
    const board=root.querySelector('.board-frame')?.getBoundingClientRect()
    const bottom=root.querySelector('.theme-card.selected .train-theme')?.getBoundingClientRect()?.bottom??0
    return {bad,extra:root.scrollHeight-root.clientHeight,cta:Math.round(bottom),width:root.scrollWidth-root.clientWidth,skew:board?Math.abs(board.width-board.height):0}
  })
  if(metrics.bad.length||metrics.width>2||metrics.skew>2)faults.push({name,width,...metrics})
  if([320,390,1366].includes(width))console.log(name,width,'scroll',metrics.extra,'start',metrics.cta)
  if(process.argv.includes('shots'))await shot(name+'-'+width)
}
try{
  await start()
  const shared={...history('go'),mode:'shared',level:undefined,side:0}
  const positions=Array.from({length:11},()=>history('go'))
  const saved=[...records,shared,...positions]
  await seed(saved)
  const sizes=[[320,640],[360,750],[390,844],[430,920],[745,800],[844,390],[1366,835]]
  for(const [width,height] of sizes)await measure('home',width,height)
  await click('.weakness-open')
  await click('.weakness-dialog .result-game.go')
  await $('.focus-report').waitFor()
  await $('.scan-status').waitFor({state:'hidden'})
  assert.equal(await $('.training-totals strong').first().innerText(),'12局')
  assert.equal(await $('.theme-card.selected').getAttribute('data-topic'),'liberty')
  assert.match(await $('.theme-name small').first().innerText(),/12局で24手/)
  await click('.training-period button:last-child')
  await $('.scan-status').waitFor({state:'hidden'})
  assert.equal(await $('.training-totals strong').first().innerText(),'10局')
  await click('.training-period button:first-child')
  await $('.scan-status').waitFor({state:'hidden'})
  await click('.training-seats summary')
  await click('.training-about summary')
  await $('.weakness-dialog h2').scrollIntoViewIfNeeded()
  await $('.weakness-dialog').evaluate(el=>el.scrollTop=0)
  for(const [w,h] of sizes)await measure('analysis',w,h)
  await click('.train-theme')
  await $('.focus-theme').waitFor()
  assert.equal((await $('.drill-number').innerText()).trim(),'1 / 5 問')
  for(const [w,h] of sizes)await measure('focus',w,h)
  await click('.drill-reveal')
  for(const [w,h] of sizes)await measure('solution',w,h)
  await back()
  assert.equal(await $('.training-totals strong').last().innerText(),'0%')
  await click('.train-entire')
  assert.equal((await $('.drill-number').innerText()).trim(),'1 / 24 問')
  await back()
  await back()
  await click('.drill-open')
  await $('.drill-start').waitFor()
  await measure('ordinary',320,640)
  await back()
  await click('.results-open')
  await $('.result-book .weakness-link').waitFor()
  await measure('results',320,640)
  assert.deepEqual(errors,[]);assert.deepEqual(api,[]);assert.deepEqual(faults,[])
  console.log('Training layout + scope switch PASS')
}finally{await local?.disconnect();await browser.close()}
