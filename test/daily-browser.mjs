import assert from 'node:assert/strict'
import {records,history,own} from './drill-fixtures.mjs'
import {games} from '../lib/game.ts'
import {basics} from '../lib/training/basics.ts'
import {chromium,webkit,devices} from 'playwright-core'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP',timezoneId:'Asia/Tokyo'})
p.setDefaultTimeout(base.startsWith("https:")?65000:45000)
p.setDefaultNavigationTimeout(120000)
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
const shot=async name=>{if(shots){await p.waitForTimeout(250);await p.screenshot({path:'work/daily-'+name+'.png'})}}
const start=async()=>{
  await p.clock.setFixedTime(new Date('2026-12-27T10:25:00+09:00'))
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
const raw=kind=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-drill-daily-v1-'+k)),kind)
const plan=async kind=>(await raw(kind)).days[0]
const meters=()=>$('.daily-goal [role=progressbar]').getAttribute('aria-valuenow')
const open=async()=>{
  await click('.daily-open')
  await $('.daily-plan').waitFor()
}
const pick=async kind=>{
  await click('.weakness-dialog .result-game.'+kind)
  await $('.training.'+kind+' .daily-plan').waitFor()
  await p.waitForFunction(k=>!!localStorage.getItem('banbiyori-drill-daily-v1-'+k),kind)
}
const target=n=>click('.daily-goals [data-goal="'+n+'"]')
const nextDay=async date=>{
  await p.clock.setFixedTime(new Date(date+'T00:03:00+09:00'))
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
}
const top=()=>$('.weakness-dialog').evaluate(el=>el.scrollTop=0)

async function layout(){
  const screen=[[320,640],[360,750],[390,844],[430,920],[520,730],[745,800],[820,700],[844,390],[960,800],[1060,760],[1366,835]]
  const faults=[]
  async function measure(label,sizes=screen){
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height})
      await p.waitForTimeout(80)
      const result=await p.evaluate(()=>{
        const root=[...document.querySelectorAll('dialog[open]')].at(-1)??document.documentElement
        const elements=[...root.querySelectorAll('button:not(.cell),.daily-goal,.daily-date,.daily-overview,.daily-text,.trend-tabs,.daily-list-title,.daily-short-detail,.daily-feedback,.daily-badge,.lobby-heading')]
        const bad=elements.filter(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.className)
        const box=root.querySelector('.daily-start')?.getBoundingClientRect()
        if(root.scrollWidth>root.clientWidth+2)bad.push('root')
        if(box&&box.bottom>innerHeight&&innerHeight>=600)bad.push('start off screen')
        return bad
      })
      if(result.length)faults.push([label,width,result])
      if([320,390,745,1366].includes(width))await shot(label+'-'+width)
    }
  }
  await measure('home')
  await open()
  await pick('reversi')
  await top()
  await measure('first')
  await target(5)
  await pick('shogi')
  await target(5)
  await top()
  await measure('five',screen.slice(0,4))
  await $('.daily-week').scrollIntoViewIfNeeded()
  await shot('week')
  await back()
  const rows=[...records,...Array.from({length:12},()=>history('chess'))]
  await seed(rows)
  await open()
  for(const k of games){
    await pick(k)
    await top()
    if(k==='chess'||k==='go'||k==='shogi')await measure('personal-'+k,screen.slice(0,4))
  }
  await back()
  assert.deepEqual(faults,[])
  console.log('Daily goal, menu, 5 games, home & dialog 320–1366px PASS')
}
const keys=day=>day.slots.map(s=>s.id)
const lesson=(kind,id)=>basics(kind).find(b=>b.id===id).question()
const ended=async()=>{await click('.drill-next');await $('.daily-end').waitFor();await click('.drill-finish')}
const progress=async (percent,done)=>{
  await p.waitForFunction(n=>document.querySelector('.daily-goal [role=progressbar]')?.getAttribute('aria-valuenow')===n,String(percent))
  assert.equal(await meters(),String(percent))
  assert.equal(await $('.daily-task.solved').count(),done)
}
const solve=async q=>{
  await input(q.item.better)
  await $('.drill-verdict.right').waitFor()
  await $('.daily-feedback').waitFor()
}
async function starters(){
  await open()
  for(const kind of games){
    await pick(kind)
    assert.equal(await $('.daily-task').count(),3)
    await target(1)
    const current=await plan(kind)
    assert.equal(current.date,'2026-12-27')
    assert.equal(current.goal,1)
    assert.equal((await $('.daily-task').getAttribute('data-source')),'basic')
    const q=lesson(kind,current.slots[0].id)
    await click('.daily-start')
    await $('.drill-puzzle.'+kind).waitFor()
    await solve(q)
    assert.match(await $('.daily-feedback').innerText(),/目標達成/)
    await ended()
    await progress(100,1)
    assert.equal(await $('.daily-date.complete').count(),1)
    assert.equal((await plan(kind)).slots[0].first,'solo')
    await click('.trend-open')
    await $('.trend-blank').waitFor()
    await click('.daily-tab')
    await progress(100,1)
  }
  assert.equal(await $('.daily-badge.complete').count(),5)
  assert.deepEqual(await original(),{})
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/banbiyori-drill-(stats-)?v1/.test(k)).length),0)
  await top()
  await shot('starter-done')
  await back()
  await reload()
  await $('.daily-open.finished').waitFor()
  await open()
  await $('.training.shogi').waitFor()
  assert.equal(await $('.daily-badge.complete').count(),5)
  const before=await plan('shogi')
  await nextDay('2026-12-28')
  await p.waitForFunction(()=>document.querySelector('.daily-overview')?.innerText.includes('12月28日'))
  await progress(0,0)
  assert.equal(await $('.daily-badge.complete').count(),0)
  assert.equal(await $('.daily-date.complete').count(),1)
  const after=await plan('shogi')
  assert.equal(after.goal,1)
  assert.notEqual(before.slots[0].id,after.slots[0].id)
  assert.equal((await raw('shogi')).days.length,2)
  console.log('Daily basics: all five games solved, goals per game, no fabricated results, persistence, new day PASS')
  await back()
}

async function personal(){
  await seed(records)
  const before=await original()
  await open()
  for(const r of records){
    const kind=r.kind
    await pick(kind)
    const current=await plan(kind)
    assert.equal(current.date,'2026-12-28')
    assert.equal(current.goal,1)
    const q=own(r).find(q=>q.key===current.slots[0].id)
    assert.ok(q,kind+' should have the own issue first')
    assert.equal(await $('.daily-task').getAttribute('data-source'),'personal')
    assert.equal(await $('.daily-task').getAttribute('data-topic'),q.item.topic)
    await click('.daily-start')
    await $('.drill-puzzle.'+kind).waitFor()
    assert.match(await $('.drill-meta b').innerText(),new RegExp(q.item.ply+'手目'))
    await input(q.item.move)
    await p.getByText('実戦と同じ手です',{exact:true}).waitFor()
    await click('.drill-reveal')
    await $('.daily-feedback').waitFor()
    await back()
    await progress(0,0)
    assert.equal((await plan(kind)).slots[0].first,'miss')
    assert.match(await $('.daily-task.attempted').innerText(),/再挑戦/)
    await click('.daily-task.attempted')
    await solve(q)
    assert.match(await $('.daily-feedback').innerText(),/解き直しで正解/)
    await ended()
    await progress(100,1)
    assert.match(await $('.daily-overview').innerText(),/自力正解 0問/)
    assert.equal((await stat(q)).solo,1)
    assert.equal((await stat(q)).miss,1)
    await click('.trend-open')
    await $('.trend-report').waitFor()
    assert.equal(await $('.practice .rate-value').innerText(),'100%')
    assert.equal(await $('.practice .trend-points button').count(),2)
    await click('.daily-tab')
    await progress(100,1)
    await target(5)
    assert.equal(await $('.daily-task').count(),5)
    await progress(20,1)
    assert.deepEqual(keys(await plan(kind)),keys(current))
    await target(1)
    await progress(100,1)
    console.log(kind,'personal menu, missed task, correct after resume, analytics, goals 1 and 5 PASS')
  }
  await back()
  assert.deepEqual(await original(),before)
}
async function course(){
  await open()
  await pick('chess')
  await target(3)
  const day=await plan('chess')
  const first=lesson('chess',day.slots[1].id)
  const second=lesson('chess',day.slots[2].id)
  await click('.daily-start')
  await click('.drill-skip')
  await click('.drill-reveal')
  assert.match(await $('.daily-feedback').innerText(),/正解で1問クリア/)
  await ended()
  await progress(33,1)
  assert.equal((await plan('chess')).slots[1].first,undefined)
  assert.equal((await plan('chess')).slots[2].first,'reveal')
  await click('.daily-start')
  await click('.drill-hint');await click('.drill-hint')
  await solve(first)
  assert.match(await $('.daily-feedback').innerText(),/ヒントで正解/)
  await click('.drill-next')
  await solve(second)
  await shot('multi-solution')
  await click('.drill-retry');await solve(second)
  await ended()
  await progress(100,3)
  assert.match(await $('.daily-overview').innerText(),/自力正解 0問/)
  await top()
  await shot('completed')
  await back()
  await reload()
  await open()
  await progress(100,3)
  assert.equal(await $('.daily-date.complete').count(),2)
  await click('.daily-start')
  await nextDay('2026-12-29')
  await $('.drill-dialog.playing').waitFor({state:'detached'})
  await progress(0,0)
  assert.equal(await $('.daily-date.complete').count(),2)
  await shot('tomorrow')
  assert.equal((await plan('chess')).goal,3)
  assert.equal((await plan('chess')).date,'2026-12-29')
  await back()
  console.log('Skip, reveal, retry, hints, no double count, mixed questions, automatic rollover PASS')
}
async function exercise(){
  await starters()
  await personal()
  await course()
}
async function crossEntry(){
  const r=records.find(r=>r.kind==='chess')
  const pair={...history('gomoku'),mode:'shared',level:undefined,side:0}
  const corrupted={...history('chess'),line:{version:1,steps:[{to:99999}]}}
  await seed([r,pair,corrupted])
  const q=own(r)[0]
  await open();await pick('chess')
  await target(1)
  assert.equal((await plan('chess')).slots[0].id,q.key)
  assert.match(await $('.training .result-warning').innerText(),/1局/)
  await back()
  await click('.drill-open');await click('.drill-library .result-game.chess')
  await click('.drill-start')
  await input(q.item.better)
  await $('.drill-verdict.right').waitFor()
  await back();await back()
  await $('.daily-open.finished').waitFor()
  await open();await progress(100,1)
  await click('.trend-tabs button:first-child')
  await click('.train-theme')
  await input(q.item.better)
  await $('.drill-verdict.right').waitFor()
  await back()
  await click('.daily-tab')
  await progress(100,1)
  assert.equal((await stat(q)).solo,2)
  await pick('gomoku')
  assert.equal(await $('.daily-task[data-source=personal]').count(),0)
  await click('.training-seats summary')
  await $('.training-seats select').selectOption('1')
  await $('.daily-task[data-source=personal]').first().waitFor()
  const chosen=await plan('gomoku')
  assert.match(chosen.slots[0].id,/-1-/)
  await target(1)
  await click('.daily-start')
  await input(own({...pair,mode:'cpu',side:1})[0].item.better)
  await $('.drill-verdict.right').waitFor()
  await ended()
  await progress(100,1)
  await $('.training-seats select').selectOption('0')
  await progress(0,0)
  assert.equal((await plan('gomoku')).slots.some(s=>s.id.includes('-1-')),false)
  await $('.training-seats select').selectOption('')
  await $('.daily-task[data-source=basic]').waitFor()
  await back()
  await p.evaluate(()=>{
    localStorage.setItem('banbiyori-drill-daily-v1-go','{')
    const set=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('banbiyori-drill-daily-v1-'))throw new DOMException('Full','QuotaExceededError')
      set.call(this,k,v)
    }
  })
  await open()
  await click('.weakness-dialog .result-game.go')
  await $('.training.go .daily-plan .drill-alert').waitFor()
  await target(5)
  assert.equal(await $('.daily-task').count(),5)
  await click('.daily-start')
  await click('.drill-reveal')
  await back()
  assert.equal(await $('.daily-task.attempted').count(),1)
  await back()
  console.log('Daily from next move and focus, duplicate, unreadable record, shared seat change, unavailable storage PASS')
}
try{
  await start()
  if(process.argv.includes('layout'))await layout()
  else if(process.argv.includes('cross'))await crossEntry()
  else await exercise()
  assert.deepEqual(errors,[])
  assert.deepEqual(api,[])
  console.log('Daily PASS',wk?'WebKit':'Chrome',offline?'offline':'online')
}catch(error){
  await shot('failed')
  console.log(errors,(await $('dialog[open]').last().innerText({timeout:1500}).catch(()=>'-')).slice(0,460))
  throw error
}finally{await local?.disconnect();await browser.close()}
