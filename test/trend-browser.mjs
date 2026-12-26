import assert from 'node:assert/strict'
import {records,history,own} from './drill-fixtures.mjs'
import {startTry} from '../lib/training/track.ts'
import {analyze} from '../lib/review/analyze.ts'
import {chromium,webkit,devices} from 'playwright-core'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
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
const shot=async name=>{if(shots){await p.waitForTimeout(250);await p.screenshot({path:'work/trend-'+name+'.png'})}}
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
const open=async()=>{await click('.weakness-open');await click('.trend-open')}
const chart=metric=>'.rate-card.'+metric+' '
const value=metric=>$(chart(metric)+'.rate-value').innerText()
const text=(metric,el)=>$(chart(metric)+el).innerText()
const change=metric=>text(metric,'.rate-change')
const points=metric=>$(chart(metric)+'.trend-points button')
const select=async kind=>{await choose(kind);await $('.trend-report').waitFor()}
const unit=u=>click('[data-unit="'+u+'"]')
const topic=key=>$('.trend-scope select').selectOption(key)
const clean={reversi:[19],chess:[[53,45],[12,28]],gomoku:[112,113],go:[20,60],shogi:[[56,47]]}
const key=q=>'banbiyori-drill-stats-v1-'+q.key
const time=day=>new Date(2024,0,day,12).getTime()
const prep=records.map(r=>({...r,at:time(1)}))
const second=records.map(r=>({...history(r.kind,clean[r.kind]),at:time(4)}))
const setup=async()=>{
  const data={}
  for(const r of prep){
    const q=own(r)[0]
    const t=startTry(undefined,'miss',time(5))
    data[key(q)]={...t,solo:2,hint:1}
  }
  await p.evaluate(data=>{for(const [key,t] of Object.entries(data))localStorage.setItem(key,JSON.stringify(t))},data)
  await seed([...prep,...second])
}
async function check(r){
  const kind=r.kind,q=own(r)[0]
  await select(kind)
  await topic(q.item.topic)
  assert.equal(await points('games').count(),2)
  assert.equal(await points('practice').count(),1)
  assert.equal(await value('games'),'0%')
  assert.equal(await value('practice'),'0%')
  assert.match(await $('.old-visits').innerText(),/3回/)
  assert.match(await $('.old-visits').innerText(),/66.7%/)
  assert.match(await text('practice','.rate-date'),/2024\/1\/5/)
  const turns=[...analyze(r)].filter(m=>m.side===r.side)
  const issues=own(r).filter(m=>m.item.topic===q.item.topic)
  const bad=issues.filter(m=>m.item.grade==='blunder').length
  const expected=n=>Math.round(n*1000/turns.length)/10
  if(bad)assert.match(await change('games'),/改善/)
  await points('games').first().click()
  assert.equal(await value('games'),expected(bad)+'%')
  await click(chart('games')+'.rate-switch')
  assert.equal(await value('games'),expected(issues.length)+'%')
  assert.match(await text('games','.rate-fraction'),new RegExp('自分の'+turns.length+'手'))
  await points('games').last().click()
  assert.match(await change('games'),/改善/)
  await click('.trend-start')
  await $('.drill-puzzle.'+kind+' .answering .cell').first().waitFor()
  assert.ok((await $('.drill-meta b').innerText()).includes(q.item.ply+'手目'))
  await input(q.item.better)
  await $('.drill-verdict.right').waitFor()
  await back()
  await $('.trend-report').waitFor()
  assert.equal(await $('.trend-scope select').inputValue(),q.item.topic)
  assert.equal(await value('practice'),'100%')
  assert.match(await change('practice'),/100ポイント改善/)
  const t=await stat(q)
  assert.equal(t.earlier.length,1)
  assert.equal(t.solo,3)
  assert.equal(t.miss,1)
  await points('practice').first().click()
  assert.equal(await value('practice'),'0%')
  await points('practice').last().click()
  await shot(kind)
  console.log(kind,'real moves, zero-mistake game, old counters, topic, solving and improvement PASS')
}
async function normalRun(){
  await open()
  await $('.trend-blank').waitFor()
  await shot('blank')
  await click('.trend-example')
  await $('.trend-demo').waitFor()
  await shot('demo')
  assert.equal(await points('games').count(),7)
  assert.equal(await value('practice'),'100%')
  await click('.trend-demo button')
  await back()
  assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('banbiyori-drill-')).length),0)
  await setup()
  await open()
  await $('.trend-report').waitFor()
  const before=await original()
  for(const r of prep)await check(r)
  assert.deepEqual(await original(),before)
  await reload()
  await open();await select('chess')
  assert.equal(await points('practice').count(),2)
  assert.equal(await value('practice'),'100%')
  await unit('day')
  assert.equal(await points('games').count(),2)
  await unit('week')
  assert.equal(await points('games').count(),1)
  await unit('month')
  // Black played two turns, then one clean turn, with one total blunder.
  assert.equal(await value('games'),'33.3%')
  await unit('five')
  assert.equal(await value('practice'),'50%')
  await unit('single')
  await click('.trend-tabs button:first-child')
  await $('.trend-theme').waitFor()
  await click('.trend-theme')
  assert.equal(await $('.trend-scope select').inputValue(),'finish')
  await click('.trend-start')
  await click('.drill-hint');await click('.drill-hint')
  await input(own(prep[1])[0].item.better)
  await $('.drill-verdict.right').waitFor()
  await back()
  assert.equal(await value('practice'),'0%')
  assert.match(await change('practice'),/100ポイント悪化/)
  await click(chart('practice')+'.rate-switch')
  assert.equal(await value('practice'),'100%')
  assert.match(await change('practice'),/変化なし/)
  await unit('five')
  assert.equal(await value('practice'),'66.7%')
  await back()
  assert.deepEqual(await original(),before)
  assert.deepEqual(api,[]);assert.deepEqual(errors,[])
  console.log('Trend PASS',wk?'WebKit':'Chrome',offline?'offline':'online','demo, calendar, weighting, hint switch, old data and persistence')
}
async function inspectLayout(){
  const sizes=[[320,640],[360,750],[390,844],[430,920],[745,800],[844,390],[1366,850]]
  const issues=[]
  async function measure(name,viewports=sizes){
    for(const [width,height] of viewports){
      await p.setViewportSize({width,height})
      const overflow=await p.evaluate(()=>{
        const dialog=document.querySelector('.weakness-dialog')
        const children=[...dialog.querySelectorAll('button,.rate-card,.rate-date,.trend-tabs,.compare-row,.theme-detail,.rate-line,.trend-hint,.trend-demo,.trend-scope,.trend-ticks')]
        const bad=children.filter(n=>n.offsetWidth&&n.scrollWidth>n.clientWidth+3).map(n=>n.className)
        if(dialog.scrollWidth>dialog.clientWidth+3)bad.push('dialog')
        for(const plot of dialog.querySelectorAll('.trend-plot')){
          const ticks=[...plot.querySelectorAll('.trend-ticks span')].map(n=>n.getBoundingClientRect())
          if(ticks.some((r,i)=>i>0&&r.left<ticks[i-1].right-1))bad.push('tick collision')
          const positions=[...plot.querySelectorAll('.trend-points i')].map(n=>n.getBoundingClientRect())
          if(positions.length>1&&!plot.querySelector('svg path'))bad.push('missing path')
          const selected=plot.querySelector('[aria-pressed=true] i')
          if(!selected)bad.push('no selected point')
          for(const b of plot.querySelectorAll('.trend-points button'))if(b.offsetWidth<25)bad.push('target')
        }
        return bad
      })
      if(overflow.length)issues.push([name,width,overflow])
      if([320,390,1366].includes(width))await shot(name+'-'+width)
    }
  }
  const pair={...history('chess'),mode:'shared',level:undefined,side:0,at:time(1)}
  const group=Array.from({length:18},(_,i)=>({...history('chess',i%3===2?clean.chess:undefined),at:time(i*35+3)}))
  const base=own(group[0])[0]
  let track
  for(let i=0;i<37;i++)track=startTry(track,i%3===1?'hint':i%2?'miss':'solo',time(i*14+3))
  await p.evaluate(([k,t])=>localStorage.setItem(k,JSON.stringify(t)),[key(base),track])
  const sharedOnly={...history('gomoku'),mode:'shared',level:undefined,side:0,at:time(1)}
  const damaged={...history('chess'),line:{version:1,steps:[{to:9999}]}}
  await seed([pair,sharedOnly,damaged,...group,{...history('go'),at:time(5)},second[0]])
  await open()
  await select('chess')
  assert.equal(await $('.trend-scope small').innerText(),'全18局')
  assert.match(await $('.training .result-warning').innerText(),/1局/)
  assert.equal(await points('games').count(),7)
  assert.equal(await points('practice').count(),7)
  await topic('finish')
  await click(chart('games')+'.rate-switch')
  await click(chart('practice')+'.rate-switch')
  await unit('month')
  await $('.weakness-dialog').evaluate(el=>el.scrollTop=0)
  await measure('months')
  await unit('single')
  assert.equal(await text('games','.rate-pager span'),'12〜18 / 18')
  await click(chart('games')+'.rate-pager button:first-child')
  assert.match(await text('games','.rate-date'),/11局目/)
  await click(chart('games')+'.rate-pager button:first-child')
  assert.equal(await text('games','.rate-pager span'),'1〜7 / 18')
  assert.ok(await $(chart('games')+'.rate-pager button:first-child').isDisabled())
  await points('games').first().click()
  assert.equal(await value('games'),'50%')
  await click(chart('games')+'.rate-pager button:last-child')
  await click(chart('games')+'.rate-pager button:last-child')
  assert.ok(await $(chart('games')+'.rate-pager button:last-child').isDisabled())
  assert.equal(await value('games'),'0%')
  await unit('five')
  assert.equal(await points('games').count(),4)
  assert.equal(await value('games'),'37.5%')
  await unit('week')
  await $(chart('practice')+'.rate-heading').scrollIntoViewIfNeeded()
  await measure('weeks',sizes.slice(0,3))
  await click('.training-seats summary')
  await $('.training-seats select').selectOption('0')
  await $('.trend-report').waitFor()
  assert.equal(await $('.trend-scope small').innerText(),'全19局')
  await topic('guard')
  assert.equal(await points('practice').count(),0)
  await $('.training-seats select').selectOption('1')
  await $('.trend-report').waitFor()
  assert.equal(await $('.trend-scope select option[value=guard]').count(),0)
  assert.equal(await $('.trend-scope select').inputValue(),'all')
  assert.equal(await points('practice').count(),7)
  await $('.training-seats select').selectOption('')
  await $('.trend-report').waitFor()
  await click('.trend-tabs button:first-child')
  await $('.theme-progress').waitFor()
  assert.equal(await $('.compare-row').count(),2)
  assert.match(await $('.theme-progress').innerText(),/5局ずつ/)
  assert.match(await $('.theme-progress').innerText(),/5回ずつ/)
  await $('.weakness-dialog').evaluate(el=>el.scrollTop=0)
  await measure('priority')
  await click('.training-period button:last-child')
  await $('.theme-progress').waitFor()
  await click('.trend-theme')
  await $('.trend-report').waitFor()
  assert.equal(await $('.trend-scope small').innerText(),'全18局')
  await select('reversi')
  assert.equal(await value('games'),'0%')
  assert.equal(await points('practice').count(),0)
  assert.equal(await $('.trend-start').count(),0)
  await measure('clean',sizes.slice(0,3))
  await select('go')
  await topic('opening')
  await $('.trend-filter-note strong').waitFor()
  await click(chart('games')+'.rate-switch')
  assert.equal(await value('games'),'33.3%')
  await choose('gomoku')
  assert.match(await $('.trend-blank h3').innerText(),/自分の手番/)
  await click('.training-seats summary')
  await $('.training-seats select').selectOption('1')
  await $('.trend-report').waitFor()
  assert.equal(await value('games'),'25%')
  await reload()
  await open();await select('gomoku')
  assert.equal(await value('games'),'25%')
  await choose('shogi')
  await click('.trend-example')
  await measure('example')
  await click('.trend-demo button')
  await back()
  assert.deepEqual(issues,[])
  assert.deepEqual(errors,[])
  assert.deepEqual(api,[])
  console.log('Long history, topic comparison, shared seats, clean matches, 320–1366px layout PASS',wk?'WebKit':'Chrome')
}
try{
  await start()
  if(process.argv.includes('layout'))await inspectLayout()
  else await normalRun()
}catch(error){
  await shot('failed')
  console.log(errors,(await $('.weakness-dialog').innerText({timeout:1500}).catch(()=>'-')).slice(0,420))
  throw error
}finally{await local?.disconnect();await browser.close()}
