import assert from 'node:assert/strict'
import {checkPlaces} from './places-check.mjs'
import {chromium,webkit,devices} from 'playwright-core'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:375,height:812},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
p.setDefaultTimeout(15000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const cell=i=>click('.cell.enabled[data-idx="'+i+'"]')
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack)
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await loaded()}
async function home(){
  await click('.match-actions .row .sub:last-child')
  await $('.lobby').waitFor()
}
async function resign(){
  await click('.match-actions .row .sub:nth-child(2)')
  await click('dialog .danger')
  await $('.result-link').waitFor()
}

const practice=kind=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-practice-v1-'+k)),kind)
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('banbiyori-local-v1')))
const at=async n=>{await p.waitForFunction(n=>document.querySelector('.replay-count b')?.innerText===String(n),n)}
const transport=label=>click('.play-buttons button[aria-label="'+label+'"]')
const exitReplay=()=>click('.replay-dialog>.modal-panel>.modal-head .icon')
const moves={
  reversi:[[19],[18],[17],[9],[1]],
  chess:[[53,45],[12,28],[54,38],[3,39]],
  gomoku:[[0],[30],[1],[45],[2],[60],[3],[16],[4]],
  go:[[1],[0],[33],[30],[9],[71],[],[]],
  shogi:[[56,47],[24,33],[64,16],[4,13],[16,6],[3,11],[6,5],[13,12],[13]]
}
async function makeGame(kind){
  await click('.game-card.'+kind);await click('.mode:not(.online)')
  const positions=[(await state()).pos]
  for(const [i,m] of moves[kind].entries()){
    if(kind==='shogi'&&i===8)await click('.tray.mine [data-drop=g]')
    if(!m.length)await click('.pass')
    for(const point of m)await cell(point)
    if(kind==='shogi'&&i===2)await click('.shogi-choice .primary')
    await p.getByText((i+1)+'手',{exact:true}).first().waitFor()
    positions.push((await state())?.pos)
  }
  if(kind==='go'){
    await click('.cell[data-idx="71"]');await click('.consent');await click('.consent')
  }
  if(kind==='reversi')await resign()
  await $('.instant-replay').waitFor()

  await $('.review-button[data-ready]').waitFor()
  assert.match(await $('.review-button').innerText(),/見直し/)
  await p.screenshot({path:'work/review-finish-'+kind+'-'+(wk?'wk':'ch')+'.png'})
  return positions
}
const examples={
  chess:[3,[57,42],39],shogi:[8,[13,5],13],go:[4,[9],9],gomoku:[8,[4],4],reversi:[3,[26]]
}
const target=()=>$('.review-board .cell.last').getAttribute('data-idx')
const seat=()=>$('.review-seat select').inputValue()
const choose=async idx=>{
  await click('.review-filter button:last-child')
  await $('.review-move select').selectOption(String(idx))
  await p.waitForFunction(n=>document.querySelector('.review-move strong')?.innerText.startsWith(n+'手目'),idx)
}
const workers=[]
p.on('worker',w=>{if(w.url().endsWith('review-v1.js'))workers.push(w.url())})
const fallback=process.argv.includes('fallback')
if(fallback)await p.addInitScript(()=>{
  const Worker=window.Worker
  window.Worker=class extends Worker{
    constructor(url,opt){if(String(url).includes('review-v1.js'))throw Error('no review worker');super(url,opt)}
  }
})
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await loaded()
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    assert.ok(await p.evaluate(async()=>!!(await caches.match('/review-v1.js'))))
    if(local)await local.disconnect()
    else await p.context().setOffline(true)
    await reload()
  }
  for(const [kind,[idx,recommend,response]] of Object.entries(examples)){
    const positions=await makeGame(kind)
    const count=workers.length
    await click('.review-button')
    await $('.review-nav').waitFor()
    assert.equal(await seat(),'all')
    await choose(idx)
    assert.equal(await target(),String(moves[kind][idx-1].at(-1)))
    assert.ok(await $('.review-card.better').isVisible())
    assert.match(await $('.review-move .grade').innerText(),/悪手|疑問手/)
    const pre=positions[idx-1]
    await checkPlaces(p,'.review-view','.review-text')
    const active=await $('.review-card.actual strong .point-key').last().getAttribute('data-point')
    assert.equal(active,await target())
    const next=await $('.review-card.better strong .point-key').last().getAttribute('data-point')
    assert.equal(next,String(recommend.at(-1)))
    if(kind==='shogi'||kind==='chess'){
      await click('.review-options .icon')
      await checkPlaces(p,'.review-view','.review-text')
      await click('.review-options .icon')
    }
    await $('.review-card.better strong .point-key').last().click()
    assert.equal(await $('.review-view .board-spots').getAttribute('data-focus'),next)
    assert.equal(await target(),active)
    await click('.review-compare button:first-child')
    assert.equal(await target(),String(pre.last.to))
    assert.equal(await $('.review-view .board-spots').getAttribute('data-focus'),null)
    await checkPlaces(p,'.review-view','.review-text',undefined,false)
    assert.equal(await $('.review-marks > g').count(),2)
    await click('.review-card.better .review-select')
    assert.equal(await $('.review-marks > g').count(),1)
    assert.equal(await target(),String(recommend.at(-1)))
    assert.equal(await $('.review-board .cell.enabled').count(),0)
    if(response!==undefined){
      await click('.review-compare button:nth-child(2)')
      assert.equal(await target(),String(response))
      await click('.review-card.actual .review-select')
    }
    await click('.review-switch')
    await at(idx)
    await checkPlaces(p,'.replay-view','.move-name')
    assert.equal(await $('.move-name .point-key').last().getAttribute('data-point'),active)
    await $('.move-name .point-key').last().click()
    assert.equal(await $('.replay-view .board-spots').getAttribute('data-focus'),active)
    await transport('1手戻る');await at(idx-1)
    assert.equal(await $('.replay-view .board-spots').getAttribute('data-focus'),null)
    await transport('1手進む');await at(idx)
    await click('.review-switch')
    await $('.review-nav').waitFor()
    assert.equal(await seat(),String(pre.turn))
    assert.equal(await target(),String(moves[kind][idx-1].at(-1)))
    await $('.review-seat select').selectOption('all')
    await choose(1)
    assert.equal(await $('.review-nav > button:first-child').isDisabled(),true)
    await click('.review-nav > button:last-child')
    assert.equal(await $('.review-move select').inputValue(),'2')
    await p.keyboard.press('ArrowLeft')
    assert.equal(await $('.review-move select').inputValue(),'1')
    await click('.review-filter button:first-child')
    assert.ok(await $('.review-card.better').isVisible())
    assert.equal(workers.length,count)
    await exitReplay();await home()
    assert.equal(await p.evaluate(()=>document.body.style.overflow),'')
    await reload()
    await click('.results-open');await click('[data-mode=shared]')
    await click('.past-game.'+kind+' .inspect-record')
    await $('.review-nav').waitFor()
    await choose(idx)
    await click('.review-card.better .review-select')
    await click('.review-practice')
    assert.ok((await $('.practice-start').innerText()).includes((idx-1)+'手目'))
    await click('.practice-dialog .level.easy')
    await click('.practice-dialog .start-cpu')
    await $('.match.solo.'+kind).waitFor()
    const t=await practice(kind)
    assert.deepEqual(t.pos,pre)
    assert.deepEqual(t.cpu,{human:pre.turn,level:'easy'})
    for(const point of recommend)await cell(point)
    await p.getByText((idx+1)+'手',{exact:true}).first().waitFor()
    assert.equal((await practice(kind)).line.steps[0].to,recommend.at(-1))
    await resign();await $('.review-button[data-ready]').waitFor()
    await click('.review-button')
    await $('.review-nav').waitFor()
    assert.equal(await seat(),String(pre.turn))
    assert.ok((await $('.review-move strong').innerText()).startsWith(idx+'手目'))
    await exitReplay();await home()
    console.log(kind,'auto review, sides, drill, replay, practice and reload PASS')
  }
  await click('.results-open');await click('[data-mode=shared]')
  assert.equal(await $('.result-scope span').innerText(),'5局')
  await click('[data-mode=practice]')
  assert.equal(await $('.result-scope span').innerText(),'5局')
  assert.deepEqual(api,[])
  assert.deepEqual(errors,[])
  if(!wk&&!fallback)assert.ok(workers.length>=15,'expected workers for each fresh record')
  console.log('Analysis PASS',wk?'WebKit':'Chrome',offline?'offline':'online',workers.length,'workers',fallback?'fallback':'')
}catch(e){
  console.log(errors,workers.length,(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-360))
  await p.screenshot({path:'work/analysis-error-'+(wk?'wk':'chrome')+'.png'}).catch(()=>{})
  throw e
}finally{await local?.disconnect();await browser.close()}
