import assert from 'node:assert/strict'
import {checkPlaces} from './places-check.mjs'
import {positionOf} from '../lib/drill/questions.ts'
import {example} from '../lib/drill/examples.ts'
import {movePlaces} from '../lib/places.ts'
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

const full=process.argv.includes('full'),fallback=process.argv.includes('fallback')
const cell=i=>click('.answering .cell.enabled[data-idx="'+i+'"]')
async function input(a){
  if(a.control==='pass')return click('.drill-pass')
  if(a.drop)await click('.answering .mine [data-drop="'+a.drop+'"]')
  if(a.from!==undefined)await cell(a.from)
  await cell(a.to)
  if(await $('.answering .confirm-point button:enabled').count())await click('.answering .confirm-point button:enabled')
  if(await $('.shogi-choice').count())await click('.shogi-choice .'+(a.promotion?'primary':'sub'))
}
// A staged result is moved to IndexedDB asynchronously. Compare the
// complete logical record before and after, regardless of the storage tier.
const saved=()=>p.evaluate(async()=>{
  const data=Object.fromEntries(Object.entries(localStorage).filter(([k])=>!k.startsWith('banbiyori-drill-')))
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
const state=q=>p.evaluate(key=>localStorage.getItem('banbiyori-drill-v1-'+key),q.key)
const shown=async q=>{
  const pos=positionOf(q)
  await $('.drill-meta').waitFor()
  assert.ok((await $('.drill-meta b').innerText()).endsWith(q.item.ply+'手目'))
  assert.equal(await $('.answering .cell').count(),pos.cells.length)
  assert.equal(await $('.drill-puzzle .point-key,.drill-puzzle .board-spots,.drill-puzzle .review-marks,.drill-explain,.drill-verdict,.drill-scenes').count(),0)
  const first=await $('.answering .cell').first().getAttribute('data-idx')
  assert.equal(+first,pos.turn&&(pos.fen||pos.shogi)?pos.cells.length-1:0)
  const occupied=await $('.answering .cell').evaluateAll(cells=>cells.filter(c=>!c.getAttribute('aria-label').includes('空き')).map(c=>+c.dataset.idx).sort((a,b)=>a-b))
  assert.deepEqual(occupied,pos.cells.flatMap((piece,i)=>piece?[i]:[]))
}
async function solve(q){
  await input(q.item.better)
  await $('.drill-verdict.right').waitFor()
  await checkPlaces(p,'.drill-view','.drill-explain',movePlaces(positionOf(q),q.item.better,q.item.tip),full)
}
const choose=async k=>{
  await click('.drill-library .result-game.'+k)
  await $('.drill-scanning').waitFor({state:'hidden'})
}
await p.addInitScript(fallback=>{
  if(fallback){
    const native=window.Worker
    window.Worker=class extends native{
      constructor(src,...args){if(String(src).includes('review-v1'))throw new Error('Worker disabled');super(src,...args)}
    }
  }
},fallback)
try{
  await start()
  await click('.drill-open')
  await $('.drill-none').waitFor()
  await shot('first')
  assert.equal(await $('.drill-start').count(),0)
  for(const r of full?records:records.slice(-1)){
    await choose(r.kind)
    await click('.drill-sample')
    const q=example(r.kind)
    await shown(q);await solve(q)
    assert.equal(await $('.drill-branch').count(),0)
    await back()
  }
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('banbiyori-drill-')||k.startsWith('banbiyori-result-')).length),0)
  const shared={...history('chess'),mode:'shared',level:undefined,side:0}
  const clean={...history('gomoku',[112,113]),at:Date.now()+10}
  const older={...history('reversi'),line:undefined}
  const long={...history('go',[1,0,33,30],19),at:Date.now()}
  const online={...history('go',[1,0,33,30],13),mode:'online',level:undefined}
  await seed([...records,shared,clean,older])
  const before=await saved()
  for(const r of records)assert.equal(before['banbiyori-result-v1-'+r.id],JSON.stringify(r))
  await click('.drill-open')
  for(const r of records){
    const all=own(r),q=all[0],kind=r.kind
    await choose(kind)
    await $('.drill-start').waitFor()
    assert.ok((await $('.drill-pack strong').innerText()).includes('0 / '+all.length+' 問'))
    await click('.drill-start')
    await shown(q)
    await shot(kind+'-quiz')
    await click('.drill-hint')
    await $('.drill-clue').waitFor()
    assert.doesNotMatch(await $('.drill-clue').innerText(),/[A-Za-z][0-9]+|[1-9][一二三四五六七八九]/u)
    await shown(q)
    assert.equal(await state(q),null)
    await click('.drill-hint')
    await input(q.item.move)
    await p.getByText('実戦と同じ手です',{exact:true}).waitFor()
    assert.equal(await $('.drill-scenes,.drill-explain,.drill-view .board-spots').count(),0)
    assert.equal(await state(q),'review')
    await click('.drill-retry')
    await shown(q)
    await solve(q)
    assert.equal(await state(q),'solved')
    assert.ok(!(await $('.drill-verdict').innerText()).includes('悪手'))
    await shot(kind+'-correct')
    await click('[data-view=actual]')
    assert.equal(+(await $('.drill-view .review-marks').getAttribute('data-to')),q.item.move.to)
    await checkPlaces(p,'.drill-view','.drill-explain',null,false)
    if(q.item.reply){
      await click('[data-view=reply]')
      assert.equal(+(await $('.drill-view .review-marks').getAttribute('data-to')),q.item.reply.to)
      await checkPlaces(p,'.drill-view','.drill-explain',null,false)
    }
    await click('[data-view=before]')
    await checkPlaces(p,'.drill-view','.drill-explain',null,false)
    await click('.drill-branch')
    await $('.practice-start').waitFor()
    assert.ok((await $('.practice-start').innerText()).includes((q.item.ply-1)+'手目'))
    await back()
    await click('.drill-next')
    for(const other of all.slice(1)){
      await shown(other)
      await click('.drill-reveal')
      assert.equal(await state(other),'review')
      await click('.drill-next')
    }
    await $('.drill-end').waitFor()
    assert.equal(await $('.drill-end strong').innerText(),'0')
    await click('.drill-missed')
    await shown(q);await back()
    assert.ok((await $('.drill-pack strong').innerText()).includes('1 / '+all.length+' 問'))
    if(all.length>1){
      await click('.drill-redo')
      await shown(all[1]);await back()
    }
    assert.deepEqual(await saved(),before)
    console.log(kind+' • '+all.length+' questions, retry, answer, highlights and progress PASS')
  }
  await back();await reload();await click('.drill-open')
  await choose('reversi')
  await click('.drill-start');await shown(own(records[0])[1])
  await solve(own(records[0])[1]);await click('.drill-next')
  await $('.drill-end').waitFor()
  assert.equal(await $('.drill-end strong').innerText(),'1')
  await click('.drill-finish');await shot('solved')
  await choose('chess')
  await click('.drill-pairs summary')
  await click('.drill-pairs button')
  await click('.drill-choice button:first-child')
  const [white]=own({...shared,mode:'cpu',side:0})
  await shown(white)
  await input({from:54,to:46})
  await p.getByText('別解も正解！',{exact:true}).waitFor()
  await click('[data-view=better]');await click('[data-view=attempt]')
  assert.equal(await $('.review-marks').getAttribute('data-to'),'46')
  await back()
  await click('.drill-choice button:nth-child(2)')
  await shown(own({...shared,mode:'cpu',side:1})[0])
  await back();await back();await back()
  assert.deepEqual(await saved(),before)
  await seed([online,long])
  const original=await saved()
  await click('.results-open')
  await $('.play-record').first().waitFor()
  assert.equal(await $('.drill-record').count(),records.length+2)
  await shot('records')
  await click('.past-game.gomoku .drill-record')
  await $('.drill-choice').waitFor()
  await p.getByText('この手番に悪手・疑問手はありません',{exact:true}).waitFor()
  await back()
  await click('.past-game.go .drill-record')
  await shown(own(long)[0])
  await input({control:'pass'})
  await $('.drill-retry').waitFor()
  await click('.drill-retry')
  await solve(own(long)[0])
  await back()
  await click('[data-mode=online]')
  await click('.drill-record')
  await shown(own(online)[0])
  await solve(own(online)[0])
  await back();await back()
  assert.deepEqual(await saved(),original)
  if(full){
    await click('.game-card.chess');await click('.mode:not(.online)')
    await $('.match.chess').waitFor()
    for(const i of [53,45,12,28,54,38,3,39])await click('.match .cell.enabled[data-idx="'+i+'"]')
    await click('.finish-drill')
    await click('.drill-choice button:first-child')
    await shown(white)
    const snapshot=await saved()
    await click('.drill-reveal')
    await click('.drill-branch')
    assert.deepEqual(await saved(),snapshot)
    await click('.practice-dialog .start-cpu')
    await $('.match.chess.solo').waitFor()
    const resumed=await p.evaluate(()=>JSON.parse(localStorage.getItem('banbiyori-practice-v1-chess')))
    assert.deepEqual(resumed.pos,JSON.parse(JSON.stringify(positionOf(white))))
    assert.equal(resumed.cpu.human,0)
    assert.equal(resumed.history.length,0)
  }
  assert.deepEqual(api,[])
  assert.deepEqual(errors,[])
  console.log('Drill PASS',wk?'WebKit':'Chrome',offline?'offline':'online',fallback?'fallback':'worker',full?'extended':'normal')
}catch(e){
  if(shots)await shot('failed')
  console.log('Failed at',await $('.drill-meta').allTextContents(),errors)
  throw e
}finally{await local?.disconnect();await browser.close()}
