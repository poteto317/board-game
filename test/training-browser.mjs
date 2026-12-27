import assert from 'node:assert/strict'
import {records,history,own} from './drill-fixtures.mjs'
import {chromium,webkit,devices} from 'playwright-core'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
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
  await p.evaluate(rows=>{for(const r of rows)localStorage.setItem('banbiyori-result-v1-'+r.id,JSON.stringify(r))},rows)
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

const cell=i=>click('.answering .cell.enabled[data-idx="'+i+'"]')
async function input(a){
  if(a.control==='pass')return click('.drill-pass')
  if(a.drop)await click('.answering .mine [data-drop="'+a.drop+'"]')
  if(a.from!==undefined)await cell(a.from)
  await cell(a.to)
  if(await $('.answering .confirm-point button:enabled').count())await click('.answering .confirm-point button:enabled')
  if(await $('.shogi-choice').count())await click('.shogi-choice .'+(a.promotion?'primary':'sub'))
}
const choose=async kind=>{
  await click('.weakness-dialog .result-game.'+kind)
  await $('.weakness-dialog .training.'+kind).waitFor()
  await $('.weakness-dialog .scan-status').waitFor({state:'hidden'})
}
const total=async()=>{
  // The first playable theme can appear while the rest of the games
  // are still being analyzed after a shared seat change.
  await $('.weakness-dialog .scan-status').waitFor({state:'hidden'})
  return $('.training-totals strong').allTextContents()
}
const stat=q=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-drill-stats-v1-'+k)),q.key)
const original=async()=>p.evaluate(async()=>{
  const data=Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('banbiyori-')&&!k.startsWith('banbiyori-drill-')))
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('banbiyori-results')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>resolve(request.result)
  })
  try{
    const rows=await new Promise((resolve,reject)=>{
      const request=db.transaction('matches','readonly').objectStore('matches').getAll()
      request.onerror=()=>reject(request.error)
      request.onsuccess=()=>resolve(request.result)
    })
    for(const row of rows)data['banbiyori-result-v1-'+row.id]=JSON.stringify(row)
    return data
  }finally{db.close()}
})
async function verifyQuestion(q){
  await $('.answering .cell').first().waitFor()
  assert.ok((await $('.drill-meta b').innerText()).includes(q.item.ply+'手目'))
  assert.equal(await $('.drill-puzzle .review-marks,.drill-puzzle .board-spots,.drill-explain').count(),0)
  assert.equal(await $('.playing .modal-head h2').innerText(),'重点練習')
}

const tag=()=>$('.theme-card.selected').getAttribute('data-topic')
const open=async k=>{await click('.weakness-open');await choose(k)}
try{
  await start()
  await open('reversi')
  await $('.training-empty').waitFor()
  await shot('empty')
  await click('.training-sample')
  await click('.drill-reveal');await back()
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('banbiyori-drill-')).length),0)
  await back()
  const shared={...history('chess'),mode:'shared',level:undefined,side:0}
  const clean=history('gomoku',[112,113])
  const old={...history('reversi'),line:undefined}
  await seed([...records,clean,old,shared])
  await click('.weakness-open')
  await $('.training .result-game').first().waitFor()
  assert.equal(await $('.training .result-game').count(),6)
  const before=await original()
  for(const r of records)assert.deepEqual(JSON.parse(before['banbiyori-result-v1-'+r.id]),JSON.parse(JSON.stringify(r)))
  for(const r of records){
    const list=own(r),k=r.kind
    await choose(k)
    await $('.train-theme').waitFor()
    assert.deepEqual(await total(),[k==='gomoku'?'2局':'1局',list.length+'手','—'])
    const selected=await tag()
    const problem=list.find(a=>a.item.topic===selected)
    assert.ok(problem)
    const text=await $('.theme-name b').first().innerText()
    await shot(k+'-first')
    await click('.train-theme')
    await verifyQuestion(problem)
    assert.equal(await $('.focus-theme').innerText(),text)
    await input(problem.item.move)
    await $('.drill-retry').waitFor()
    await click('.drill-retry')
    await input(problem.item.better)
    await $('.drill-verdict.right').waitFor()
    const mark=await stat(problem)
    assert.equal(mark.miss,1);assert.equal(mark.repaired,1);assert.equal(mark.solo,0)
    await back()
    await $('.review-focus').waitFor()
    assert.equal((await total())[2],'0%')
    await shot(k+'-retry')
    await click('.review-focus')
    await verifyQuestion(problem)
    await input(problem.item.better)
    await click('.drill-next')
    assert.equal(await $('.drill-end strong').innerText(),'1')
    assert.equal(await $('.drill-finish').innerText(),'弱点分析に戻る')
    await click('.drill-finish')
    assert.equal((await total())[2],'50%')
    assert.equal(await $('.review-focus').count(),0)
    const sameTopic=list.filter(a=>a.item.topic===selected)
    if(list.length>1&&sameTopic.length===1)assert.notEqual(await tag(),selected)
    await click('.theme-card[data-topic="'+selected+'"] .theme-title')
    assert.ok((await $('.theme-numbers').innerText()).includes('自力正解 1 / 2回'))
    await shot(k+'-after')
    if(sameTopic.length>1){
      assert.match(await $('.theme-key').innerText(),new RegExp('未挑戦 '+(sameTopic.length-1)))
      await click('.train-theme')
      await verifyQuestion(sameTopic.find(a=>a.key!==problem.key))
      await back()
    }
    assert.deepEqual(await original(),before)
    console.log(k,selected,'direct retry records one miss and one recovery, unaided success reprioritizes PASS')
  }
  await choose('chess')
  await click('.training-seats summary')
  await $('.training-seats select').selectOption('0')
  await $('.theme-card[data-topic=guard]').waitFor()
  assert.equal((await total())[0],'2局')
  await click('.theme-card[data-topic=guard] .theme-title')
  await click('.train-theme')
  await verifyQuestion(own({...shared,mode:'cpu',side:0})[0])
  await click('.drill-reveal')
  await back()
  await reload()
  await open('chess')
  assert.equal((await total())[0],'2局')
  assert.equal((await total())[2],'33%')
  await click('.training-seats summary')
  assert.equal(await $('.training-seats select').inputValue(),'0')
  await $('.training-seats select').selectOption('1')
  await $('.focus-report').waitFor()
  assert.equal(await $('.theme-card[data-topic=guard]').count(),0)
  assert.equal((await total())[2],'50%')
  await $('.training-seats select').selectOption('')
  await $('.focus-report').waitFor()
  assert.equal((await total())[0],'1局')
  await back()
  const k=records[1],problem=own(k)[0]
  await click('.drill-open')
  await click('.drill-library .result-game.chess')
  await click('.drill-start')
  await click('.drill-hint')
  await click('.drill-hint')
  await input(problem.item.better)
  await $('.drill-verdict.right').waitFor()
  await back()
  await click('.drill-intro .weakness-link')
  await $('.review-focus').waitFor()
  assert.equal((await total())[2],'33%')
  assert.ok((await $('.theme-numbers').innerText()).includes('ヒントで正解 1回'))
  assert.equal((await stat(problem)).hint,1)
  await click('.review-focus')
  await click('.drill-hint')
  await input(problem.item.better)
  await click('.drill-next')
  assert.equal(await $('.drill-end strong').innerText(),'0')
  await click('.drill-missed')
  await verifyQuestion(problem)
  await back();await back()
  await click('.drill-library .result-game.shogi')
  await $('.drill-start').waitFor()
  assert.match(await $('.drill-pack strong').innerText(),/1 \/ 3/)
  await click('.drill-intro .weakness-link')
  await $('.weakness-dialog .train-theme').waitFor()
  const otherTopic=await tag()
  const remaining=own(records[4]).filter(q=>q.item.topic===otherTopic).at(-1)
  await click('.train-theme')
  await verifyQuestion(remaining)
  await input(remaining.item.better)
  await $('.drill-verdict.right').waitFor()
  await back();await back()
  assert.match(await $('.drill-pack strong').innerText(),/2 \/ 3/)
  await back()
  await click('.results-open')
  await click('.result-book .result-game.go')
  await click('.result-book .weakness-link')
  await $('.weakness-dialog .training.go .focus-report').waitFor()
  assert.equal((await total())[1],'3手')
  await click('.mix-focus')
  await $('.drill-skip').first().click()
  await back()
  assert.equal((await total())[2],'50%')
  await back();await back()
  assert.deepEqual(await original(),before)
  assert.deepEqual(api,[]);assert.deepEqual(errors,[])
  console.log('Training PASS',wk?'WebKit':'Chrome',offline?'offline':'online','sharing, profile persistence, hints, skips, ordinary drills, records unchanged')
}catch(e){
  await shot('failed')
  console.log(errors,await $('.training-summary').allTextContents())
  throw e
}finally{await local?.disconnect();await browser.close()}
