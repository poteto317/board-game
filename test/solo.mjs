import {memberBook,readGame} from './member-book.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {ladderOf} from '../lib/cpu/ladder.ts'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline'),fallback=process.argv.includes('fallback')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:390,height:844},deviceScaleFactor:1,locale:'ja-JP',hasTouch:true})
await memberBook(p)
p.setDefaultTimeout(12500)
const errors=[],requests=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')requests.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
await p.addInitScript(disabled=>{
  window.testWorkers={received:0,failed:0}
  if(disabled){window.Worker=undefined;return}
  window.Worker=class extends Worker{
    constructor(...args){
      super(...args)
      this.addEventListener('message',()=>window.testWorkers.received++)
      this.addEventListener('error',()=>window.testWorkers.failed++)
    }
  }
},fallback)
const $=s=>p.locator(s)
const click=async s=>$(s).first().click()
const label=s=>p.getByText(s,{exact:true}).first().waitFor()
const ply=n=>label(n+'手')
const read=kind=>readGame(p,'banbiyori-cpu-v1-'+kind)
const home=async()=>{
  await click('.match-actions .row .sub:last-child')
  if(await $('dialog[open] .primary').count())await click('dialog .primary')
  await $('.lobby').waitFor()
}
const config=async(kind,l,side,quick=false)=>{
  if(quick){
    await click('.solo-shortcut')
    await click('.solo-game.'+kind)
  }else{
    await click('.game-card.'+kind)
    await click('.cpu-entry')
  }
  await click('.level.'+l)
  await click('.side-picker button:nth-child('+(side+1)+')')
  assert.equal(await $('.level.'+l).getAttribute('aria-pressed'),'true')
  await click('.start-cpu')
  await $('.match.solo.'+kind).waitFor()
}
const first=async(kind,side)=>{
  let points
  if(kind==='chess')points=side?[12,28]:[52,36]
  if(kind==='shogi')points=side?[24,33]:[56,47]
  if(kind==='go'||kind==='gomoku'||kind==='reversi'){
    await click('.cell.enabled')
    return
  }
  for(const i of points)await click('.cell.enabled[data-idx="'+i+'"]')
}
const resign=async()=>{
  await click('.match-actions .row .sub:nth-child(2)')
  await click('dialog .danger')
  await label('CPUの勝ち')
  await label('投了')
}
async function checkGame(kind,level,human){
  await config(kind,level,human,!!human)
  await label('あなたの番')
  await ply(human)
  if(['chess','shogi'].includes(kind))assert.equal(await $('.cell').first().getAttribute('data-idx'),String(human?(kind==='chess'?63:80):0))
  const before=await read(kind)
  // In Go, "Strong" stands for a new CPU with an ID.
  const ladder=ladderOf(kind)
  assert.deepEqual(before.cpu,{...(ladder?ladder.at(ladder.marks[level]):{level}),human})
  assert.equal(before.pos.turn,human)
  assert.equal(await $('.match-actions .row button:first-child').isDisabled(),true)
  await first(kind,human)
  await ply(human+1)
  assert.equal(await $('.cell.enabled').count(),0)
  await ply(human+2);await label('あなたの番')
  const after=await read(kind)
  assert.equal(after.pos.turn,human)
  assert.equal(after.history.length,1)
  assert.notDeepEqual(after.pos.cells,before.pos.cells)
  await click('.match-actions .row button:first-child')
  await ply(human)
  assert.deepEqual((await read(kind)).pos,before.pos)
  await resign()
  assert.equal(await read(kind),null)
  await home()
}
async function extra(){
  await config('chess','hard',0)
  await first('chess',0)
  await label('CPUが考え中')
  await click('.match-actions .row button:first-child')
  await ply(0)
  await p.waitForTimeout(1450)
  assert.equal((await read('chess')).pos.ply,0)
  await first('chess',0)
  await home()
  await p.waitForTimeout(1200)
  assert.equal((await read('chess')).pos.ply,1)
  await p.reload({waitUntil:'domcontentloaded'})
  await click('.solo-continue')
  await ply(2)
  await home()
  const snapshot=await read('chess')
  await config('go','normal',0)
  await first('go',0)
  await ply(2)
  await click('.pass')
  await label('地の確認')
  await click('[data-idx="0"]')
  await $('.dead-mark').waitFor()
  await click('.resume-play')
  await ply(5)
  assert.equal((await read('go')).pos.go.review,undefined)
  await click('.pass')
  await label('地の確認')
  await click('.consent')
  await $('.change-level').waitFor()
  await click('.match-actions .primary')
  await ply(0);await label('あなたの番')
  assert.equal((await read('go')).cpu.level,'normal')
  await home()
  assert.deepEqual(await read('chess'),snapshot)
  assert.equal(await $('.solo-continue').count(),2)
  await click('.game-card.go');await click('.cpu-entry')
  await click('.start-cpu');await click('dialog .sub')
  await click('.resume-cpu');await label('あなたの番')
  await resign()
  await click('.change-level')
  await click('.level.easy')
  await click('.side-picker button:last-child')
  await click('.sizes button:last-child')
  await click('.start-cpu')
  await ply(1)
  assert.equal(await $('.cell').count(),361)
  assert.deepEqual((await read('go')).cpu,{human:1,level:'easy'})
  await click('.cell.enabled');await click('.confirm-point button')
  await ply(3)
  await home()
  await click('.game-card.go');await click('.cpu-entry')
  assert.equal(await $('.level.easy').getAttribute('aria-pressed'),'true')
  assert.equal(await $('.side-picker button:last-child').getAttribute('aria-pressed'),'true')
  await click('.start-cpu');await click('.replace-game')
  await ply(1)
  await home()
  await click('.game-card.shogi');await click('.mode:not(.online)')
  await first('shogi',0);await ply(1);await home()
  const pair=await p.evaluate(()=>testBook.getItem('banbiyori-local-v1'))
  await config('shogi','normal',0);await first('shogi',0);await ply(2);await home()
  assert.equal(await p.evaluate(()=>testBook.getItem('banbiyori-local-v1')),pair)
  console.log('interrupt, cancel, suspend/resume, scoring, rematch, replacement, settings and separate progress PASS')
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await p.waitForFunction(async()=>!!(await caches.match('/cpu-v1.js')))
    await p.context().setOffline(true)
    await p.reload({waitUntil:'domcontentloaded'})
    await p.waitForFunction(()=>!!window.banbiyoriBack)
  }
  const kinds=['reversi','chess','gomoku','go','shogi']
  let expected=0
  if(!process.argv.includes('only-extra'))for(const kind of kinds){
    const levels=fallback?['hard']:['easy','normal','hard']
    const sides=fallback?[1]:[0,1]
    for(const l of levels)for(const s of sides){await checkGame(kind,l,s);expected+=1+s}
    console.log(kind,levels,sides,'responses, side, undo, resign PASS')
  }
  if(!fallback&&!process.argv.includes('only-matrix'))await extra()
  const counts=await p.evaluate(()=>window.testWorkers)
  console.log('Workers (current document)',counts)
  assert.equal(counts.failed,0)
  if(!fallback)assert(counts.received>=(process.argv.includes('only-matrix')?expected:1))
  assert.deepEqual(errors,[])
  assert.deepEqual(requests,[])
  console.log('solo PASS',wk?'WebKit':'Chrome',offline?'offline':'connected',fallback?'fallback':'worker')
}catch(e){
  console.log(errors,await p.evaluate(()=>window.testWorkers).catch(()=>'-'))
  console.log((await p.locator('body').innerText({timeout:800}).catch(()=>'-')).slice(0,280))
  await p.screenshot({path:'work/solo-error-'+(wk?'wk':offline?'off':fallback?'fallback':'chrome')+'.png',fullPage:true}).catch(()=>{})
  throw e
}finally{await browser.close()}
