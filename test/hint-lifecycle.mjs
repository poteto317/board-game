import {memberBook,readGame} from './member-book.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit')
const base=siteUrl
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
await memberBook(p)
p.setDefaultTimeout(base.startsWith("https:")?25000:10000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const cell=i=>click('.cell.enabled[data-idx="'+i+'"]')
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack)
async function resign(){
  await click('.match-actions .row .sub:nth-child(2)')
  await click('dialog .danger')
  await $('.result-link').waitFor()
}

const label=s=>p.getByText(s,{exact:true}).first().waitFor()
const ply=n=>label(n+'手')
const read=kind=>readGame(p,'banbiyori-cpu-v1-'+kind)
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

// Keep the opponent's Worker real, but control delivery of hint replies
// to reproduce an old worker responding after dismissal, undo, or a move.
await p.addInitScript(()=>{
  const Native=window.Worker
  window.requests=[]
  window.Worker=function(url,options){
    if(!String(url).endsWith('hint-v1.js'))return new Native(url,options)
    return {
      postMessage(pos){this.pos=pos;window.requests.push(this)},
      terminate(){this.stopped=true}
    }
  }
  window.deliver=(idx,to=112)=>{
    const req=window.requests[idx]
    req.onmessage({data:{move:{to},goal:'TEST',reason:'expired suggestion '+idx}})
  }
})
const stopped=i=>p.waitForFunction(i=>window.requests[i]?.stopped,i)
async function request(i){
  await click('.hint-button:enabled')
  await $('.hint-wait').waitFor()
  await p.waitForFunction(i=>window.requests.length===i+1,i)
}
async function checkHidden(){
  assert.equal(await $('.hint-card,.hint-wait,.review-marks,.board-spots').count(),0)
  assert.equal(await $('.hint-button').getAttribute('aria-pressed'),'false')
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await loaded()
  await config('gomoku','easy',0)
  const original=await read('gomoku')
  await request(0)
  await click('.hint-button')
  await stopped(0)
  await request(1)
  await p.evaluate(()=>window.deliver(0))
  assert.equal(await $('.hint-wait').count(),1)
  await cell(0)
  await stopped(1)
  await ply(2)
  await p.evaluate(()=>window.deliver(1))
  await checkHidden()
  const second=await read('gomoku')
  assert.equal(second.line.steps[0].to,0)
  await request(2)
  await click('.match-actions .row button:first-child')
  await stopped(2);await ply(0)
  await p.evaluate(()=>window.deliver(2))
  await checkHidden()
  assert.deepEqual((await read('gomoku')).pos,original.pos)
  await request(3)
  await click('.board-tools .link')
  await stopped(3)
  await click('dialog .modal-head .icon')
  await checkHidden()
  // A broken worker must never display or play an invalid suggestion.
  await request(4)
  await p.evaluate(()=>window.deliver(4,999))
  await stopped(4)
  await $('.hint-card').waitFor()
  assert.equal(await $('.hint-move').getAttribute('title'),'H8')
  assert.equal(await $('.hint-move .point-key').getAttribute('data-point'),'112')
  assert.equal(await $('.board-spots [data-spot="112"]').count(),1)
  assert.doesNotMatch(await $('.hint-reason').innerText(),/expired/)
  // The player can ignore the suggestion without accepting or closing it.
  await cell(3);await ply(2)
  await checkHidden()
  const different=await read('gomoku')
  assert.equal(different.line.steps[0].to,3)
  assert.equal(different.line.steps.length,2)
  // A non-responsive worker times out; the fallback still returns advice.
  await request(5)
  await stopped(5)
  await $('.hint-card').waitFor()
  await p.evaluate(()=>window.deliver(5))
  assert.doesNotMatch(await $('.hint-reason').innerText(),/expired/)
  assert.deepEqual(await read('gomoku'),different)
  await resign()
  assert.equal(await $('.hint-card,.hint-button,.hint-wait').count(),0)
  assert.deepEqual(errors,[])
  assert.deepEqual(api,[])
  console.log('Hint dismissal, independent moves, late replies, undo, invalid replies and timeout PASS')
}finally{await browser.close()}
