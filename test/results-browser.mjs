import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {initial,play} from '../lib/game.ts'

const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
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
const close=()=>click('.result-book .icon')
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack)
const read=kind=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-cpu-v1-'+k)),kind)
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await loaded()}
async function home(unfinished=false){
  await click('.match-actions .row .sub:last-child')
  if(unfinished)await click('dialog .primary')
  await $('.lobby').waitFor()
}
async function resign(){
  await click('.match-actions .row .sub:nth-child(2)')
  await click('dialog .danger')
  await $('.result-link').waitFor()
}
async function totals(n,w,l,d,rate){
  await p.getByText(n+'局',{exact:true}).first().waitFor()
  assert.deepEqual(await $('.counters b').allTextContents(),[w,l,d].map(String))
  assert.equal(await $('.win-ring b').innerText(),rate)
  assert.equal(await $('.result-warning').count(),0)
}
async function row(id,w,l,d,rate){
  const selector='tr[data-row="'+id+'"]'
  assert.deepEqual(await $(selector+' td').allTextContents(),[w,l,d,rate].map(String))
}
function played(kind,moves){
  return moves.reduce((pos,m)=>play(pos,typeof m==='number'?{to:m}:{from:m[0],to:m[1],promotion:m[2]}),initial(kind))
}
// Only the position before the last move is seeded in the isolated browser.
// The normal resume flow upgrades old saves and the real UI finishes the game.
async function resume(pos,human,level,act){
  assert.equal(pos.outcome,undefined)
  await p.evaluate(t=>localStorage.setItem('banbiyori-cpu-v1-'+t.pos.kind,JSON.stringify(t)),{pos,cpu:{level,human},history:[]})
  await reload()
  await click('.solo-continue')
  await $('.match.solo.'+pos.kind).waitFor()
  if(human===pos.turn)assert.match((await read(pos.kind)).id,/^[a-f0-9]{32}$/)
  await act()
  await click('.result-link')
  assert.equal(await $('.result-game.'+pos.kind).getAttribute('aria-pressed'),'true')
  assert.equal(await $('.result-modes [data-mode=cpu]').getAttribute('aria-pressed'),'true')
  assert.equal(await read(pos.kind),null)
}
async function leave(){await close();await home()}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await loaded()
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await p.context().setOffline(true)
    await reload()
  }
  await click('.solo-shortcut');await click('.solo-game.gomoku');await click('.level.easy')
  await click('.side-picker button:first-child');await click('.start-cpu')
  const first=await read('gomoku')
  await cell(112)
  await home(true)
  await click('.results-open');await totals(0,0,0,0,'—')
  await close();await reload()
  await click('.solo-continue')
  assert.equal((await read('gomoku')).id,first.id)
  await resign();await click('.result-link')
  await totals(1,0,1,0,'0%');await row('easy',0,1,0,'0%')
  await close();await click('.match-actions .primary')
  assert.notEqual((await read('gomoku')).id,first.id)
  await resign();await home()
  await reload();await click('.results-open')
  await totals(2,0,2,0,'0%');await close()
  await resume(played('gomoku',[112,127,111,126,113,128,114,129]),0,'normal',()=>cell(110))
  await totals(3,1,2,0,'33.3%')
  await row('normal',1,0,0,'100%');await row('easy',0,2,0,'0%');await row('hard',0,0,0,'—')
  await leave()
  console.log('interrupted game, resume, replay, separate levels and completed line PASS')
  const reversi=initial('reversi')
  reversi.cells.fill('');reversi.cells[8]=reversi.cells[9]='w'
  reversi.cells[16]=reversi.cells[17]=reversi.cells[18]='b'
  await resume(reversi,0,'easy',()=>cell(0))
  await totals(1,1,0,0,'100%');await leave()
  await resume(played('shogi',[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12]]),0,'hard',async()=>{
    await click('.tray.mine [data-drop=g]');await cell(13)
  })
  await row('hard',1,0,0,'100%');await leave()
  await resume(play(initial('go',13),{to:0}),1,'normal',async()=>{
    await click('.pass')
    await $('.consent').waitFor()
    assert.equal(await $('.result-link').count(),0)
    await click('.cell[data-idx="0"]');await $('.dead-mark').waitFor()
    await click('.consent')
  })
  await totals(1,1,0,0,'100%')
  assert.match(await $('.past-info').innerText(),/13路/)
  await leave()
  console.log('reversi, shogi drop mate, Go score confirmation and board size PASS')
  const mate=played('chess',[[53,45],[12,28],[54,38]])
  await resume(mate,1,'hard',async()=>{await cell(3);await cell(39)})
  await totals(1,1,0,0,'100%');await leave()
  const repetition=played('chess',[[62,45],[6,21],[45,62],[21,6],[62,45],[6,21],[45,62]])
  await resume(repetition,1,'normal',async()=>{await cell(21);await cell(6)})
  await row('normal',0,0,1,'—')
  await totals(2,1,0,1,'100%');await leave()
  await resume(mate,0,'hard',async()=>{})
  await totals(3,1,1,1,'50%');await row('hard',1,1,0,'50%')
  assert.match(await $('.past-info').first().innerText(),/チェックメイト/)
  await leave()
  await click('.solo-shortcut');await click('.solo-game.chess');await click('.level.hard')
  assert.match(await $('.personal-best').innerText(),/1勝 1敗 0分/)
  await click('dialog .icon')
  console.log('chess human checkmate, CPU checkmate, repetition draw, setup stats PASS')
  await click('.game-card.chess');await click('.mode:not(.online)')
  await resign();await click('.result-link')
  assert.equal(await $('.result-modes [data-mode=shared]').getAttribute('aria-pressed'),'true')
  await totals(1,0,1,0,'0%');await row('0',0,1,0,'0%');await row('1',1,0,0,'100%')
  await leave();await reload();await click('.results-open')
  await totals(9,5,3,1,'62.5%')
  assert.equal(await $('.past-game').count(),9)
  await click('.result-modes [data-mode=online]');await totals(0,0,0,0,'—')
  await click('.result-modes [data-mode=shared]');await totals(1,0,1,0,'0%')
  assert.deepEqual(errors,[]);assert.deepEqual(api,[])
  console.log('separate modes, 9 CPU results and 1 shared result persisted PASS',wk?'WebKit':'Chrome',offline?'offline':'online')
}catch(e){
  console.log(errors,(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-500))
  await p.screenshot({path:'work/book-error-'+(wk?'wk':'chrome')+'.png',fullPage:true}).catch(()=>{})
  throw e
}finally{await browser.close()}
