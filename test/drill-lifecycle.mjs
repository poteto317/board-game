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
  await p.evaluate(rows=>{for(const r of rows)localStorage.setItem('banbiyori-result-v1-'+r.id,JSON.stringify(r))},rows)
  await reload()
}
const back=async()=>{assert.ok(await p.evaluate(()=>window.banbiyoriBack()))}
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

// Verify that cancelled or failed work cannot add a stale question to a
// different collection and that a full storage area cannot lose the game.
await p.addInitScript(()=>{
  window.trials={held:0,stopped:0,running:0,peak:0,started:0}
  const native=window.Worker
  window.Worker=class extends native{
    constructor(src,...args){super(src,...args);this.track=String(src).includes('review-v1')}
    postMessage(data,...rest){
      if(this.track){
        const t=window.trials
        t.started++
        t.peak=Math.max(t.peak,++t.running)
        if(data.kind==='chess'&&!t.held){this.held=true;t.held++;return}
      }
      super.postMessage(data,...rest)
    }
    terminate(){
      if(this.track&&!this.closed){
        this.closed=true
        const t=window.trials
        t.running--
        if(this.held)t.stopped++
      }
      super.terminate()
    }
  }
  const set=Storage.prototype.setItem
  Storage.prototype.setItem=function(k,v){
    if(k.startsWith('banbiyori-drill-'))throw new DOMException('No space for mark','QuotaExceededError')
    return set.call(this,k,v)
  }
})
const choose=k=>click('.drill-library .result-game.'+k)
const done=async()=>{
  await $('.drill-start').waitFor()
  await $('.drill-scanning').waitFor({state:'hidden'})
}
const wrongTurn=()=>$('.drill-meta').innerText()
try{
  await start()
  const broken={...history('go'),line:{version:1,steps:[{to:9999}]},at:Date.now()+100}
  const group=Array.from({length:14},()=>history('reversi'))
  await seed([broken,...records,...group])
  await click('.drill-open');await choose('chess')
  await p.waitForFunction(()=>window.trials.held===1)
  await choose('go')
  await done()
  assert.ok((await $('.drill-pack .result-warning').innerText()).includes('1局'))
  assert.equal(await p.evaluate(()=>window.trials.stopped),1)
  await click('.drill-start')
  assert.ok((await wrongTurn()).includes('囲碁'))
  await click('.drill-skip')
  assert.ok((await wrongTurn()).includes('4手目'))
  await click('.drill-reveal')
  await $('.drill-alert').waitFor()
  await back()
  await click('.drill-redo')
  assert.ok((await wrongTurn()).includes('4手目'))
  await click('.drill-view .answering .cell[data-idx="9"]')
  await $('.drill-verdict.right').waitFor()
  await $('.drill-alert').waitFor()
  await back()
  assert.equal(await $('.drill-redo').count(),0)
  assert.match(await $('.drill-pack strong').innerText(),/1 \/ 3/)
  await choose('chess');await done()
  await click('.drill-start')
  assert.ok((await wrongTurn()).includes('チェス'))
  await back()
  await choose('reversi')
  await done()
  assert.match(await $('.drill-pack strong').innerText(),/0 \/ 30/)
  const t=await p.evaluate(()=>window.trials)
  assert.equal(t.peak,1)
  assert.equal(t.running,0)
  await choose('shogi');await done()
  const count=await p.evaluate(()=>window.trials.started)
  await choose('reversi');await done()
  assert.equal(await p.evaluate(()=>window.trials.started),count)
  await back()
  await click('.weakness-open')
  await click('.weakness-dialog .result-game.go')
  await $('.weakness-dialog .focus-report').waitFor()
  await $('.scan-status').waitFor({state:'hidden'})
  assert.match(await $('.training .result-warning').innerText(),/1局/)
  assert.deepEqual(await $('.training-totals strong').allTextContents(),['1局','3手','50%'])
  assert.match(await $('.training-summary').innerText(),/1 \/ 2回/)
  await click('.train-theme')
  await click('.drill-reveal')
  await $('.drill-alert').waitFor()
  await back()
  await $('.review-focus').waitFor()
  assert.deepEqual(await $('.training-totals strong').allTextContents(),['1局','3手','33%'])
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('banbiyori-drill-')).length),0)
  await back()
  await click('.results-open');await $('.result-scope span').waitFor()
  assert.equal(await $('.result-scope span').innerText(),'20局')
  assert.deepEqual(errors,[]);assert.deepEqual(api,[])
  console.log('Drill PASS: cancelled scan, damaged record, storage full, in-memory training stats, skipped and retried, single worker, 30 questions, cached index, original 20 games')
}finally{await local?.disconnect();await browser.close()}
