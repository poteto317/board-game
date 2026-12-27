import {memberBook,readGame} from './member-book.mjs'
import assert from 'node:assert/strict'
import {checkPlaces,checkReason} from './places-check.mjs'
import {hintPlaces} from '../lib/places.ts'
import {chromium,webkit,devices} from 'playwright-core'
import {suggest} from '../lib/hint/suggest.ts'
import {hintName,hintLine} from '../lib/hint/types.ts'
import {games} from '../lib/game.ts'
import {offlineOrigin} from './offline-origin.mjs'

const siteUrl=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const local=wk&&offline&&new URL(siteUrl).hostname==='127.0.0.1'?await offlineOrigin():null
const base=local?.url??siteUrl
if(local)console.log('Using dist/client on a temporary loopback origin for the offline WebKit test')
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

const fallback=process.argv.includes('fallback'),full=process.argv.includes('full')
const tag=wk?'wk':'ch'
const snapshot=()=>p.evaluate(()=>JSON.stringify(testBook))
const shot=async name=>{if(process.argv.includes('shots'))await p.screenshot({path:'work/hint-'+name+'-'+tag+'.png'})}
await p.addInitScript(disabled=>{
  window.hintCount=0
  window.Worker=class extends Worker{
    constructor(url,opt){
      const advice=String(url).includes('hint-v1.js')
      if(disabled&&advice)throw Error('unavailable')
      super(url,opt)
      if(advice)this.addEventListener('message',()=>window.hintCount++)
    }
  }
},fallback)
const count=()=>p.evaluate(()=>window.hintCount)
const noHint=async()=>assert.equal(await $('.hint-button,.hint-card,.hint-dialog').count(),0)
const checkWidth=async()=>assert.ok(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.hint-card,.game-info,.hint-view-info')]
  .every(el=>el.scrollWidth<=el.clientWidth+1)),'overflow')
async function inspect(pos,note,reverse,kind){
  const {frames,moves}=hintLine(pos,note)
  const saved=await snapshot()
  const start=await count()
  await click('.hint-button')
  await $('.hint-move').waitFor()
  assert.equal(await count(),start+(fallback?0:1))
  assert.equal(await $('.hint-move').getAttribute('title'),hintName(pos,note.move))
  await checkReason(p,pos,note)
  await checkPlaces(p,'main.match','.hint-card',hintPlaces(pos,note))
  assert.equal(await $('.hint-button').getAttribute('aria-pressed'),'true')
  const mark=$('main .review-marks')
  assert.equal(await mark.getAttribute('data-to'),String(note.move.to))
  assert.equal(await mark.getAttribute('data-from'),note.move.from===undefined?null:String(note.move.from))
  // Check actual screen coordinates too, including rotated chess and shogi.
  const delta=await p.evaluate(to=>{
    const cell=document.querySelector('[data-idx="'+to+'"]').getBoundingClientRect()
    const tip=document.querySelector('.review-marks rect,.review-marks circle').getBoundingClientRect()
    return Math.hypot(cell.x+cell.width/2-tip.x-tip.width/2,cell.y+cell.height/2-tip.y-tip.height/2)
  },note.move.to)
  assert.ok(delta<2,'overlay off by '+delta+' pixels')
  await checkWidth()
  if(!reverse)await shot(kind)
  await click('.hint-link')
  await $('.hint-dialog').waitFor()
  assert.equal(await $('.hint-dialog .cell.enabled').count(),0)
  assert.equal(await $('.hint-steps button').count(),frames.length)
  assert.equal(await $('.hint-steps button').nth(1).getAttribute('aria-pressed'),'true')
  for(const [i] of frames.entries()){
    await $('.hint-steps button').nth(i).click()
    assert.equal(await $('.hint-steps button').nth(i).getAttribute('aria-pressed'),'true')
    const idx=Math.max(0,i-1)
    const action=moves[idx]
    assert.equal(await $('.hint-line strong').getAttribute('title'),hintName(frames[idx],action))
    await checkPlaces(p,'.hint-view','.hint-view-info',hintPlaces(pos,note,action),i===1&&!full)
    if(i&&action.to>=0)assert.equal(await $('.hint-dialog .cell.last').getAttribute('data-idx'),String(action.to))
    if(i===1&&!reverse)await shot(kind+'-line')
    await checkWidth()
  }
  if(reverse)await p.evaluate(()=>window.banbiyoriBack())
  else await click('.hint-return')
  await $('.hint-dialog').waitFor({state:'detached'})
  assert.equal(await p.evaluate(()=>document.body.style.overflow),'')
  assert.equal(await snapshot(),saved)
  await click('.hint-button')
  assert.equal(await $('.hint-card,main .review-marks,main .board-spots').count(),0)
  await click('.hint-button')
  await $('.hint-card').waitFor()
  assert.equal(await count(),start+(fallback?0:1))
  assert.equal(await snapshot(),saved)
}
async function match(kind,human,level){
  await config(kind,level,human,!!human)
  await label('あなたの番');await ply(human)
  const {pos}=await read(kind)
  const hint=suggest(pos)
  await inspect(pos,hint,human,kind)
  const {move}=hint
  if(move.from!==undefined)await cell(move.from)
  await cell(move.to)
  if(pos.go?.n>9)await cell(move.to)
  await ply(human+1)
  assert.ok(await $('.hint-button').isDisabled())
  assert.equal(await $('.hint-card,main .review-marks,main .board-spots').count(),0)
  await ply(human+2)
  await label('あなたの番')
  const t=await read(kind)
  assert.equal(t.pos.ply,human+2)
  assert.equal(t.line.steps[human].to,move.to)
  assert.equal(t.history.length,1)
  assert.equal(await $('.hint-button').getAttribute('aria-pressed'),'false')
  await click('.hint-button');await $('.hint-card').waitFor()
  await click('.match-actions .row button:first-child')
  await ply(human)
  assert.equal(await $('.hint-card,main .review-marks,main .board-spots').count(),0)
  assert.deepEqual((await read(kind)).pos,pos)
  if(kind==='go'){
    await click('.pass');await label('地の確認')
    await noHint()
    await click('.resume-play');await label('あなたの番')
    await $('.hint-button:enabled').waitFor()
  }
  await resign();await noHint()
  await home()
  console.log(kind,human,level,'PASS')
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await loaded()
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    assert.ok(await p.evaluate(async()=>!!(await caches.match('/hint-v1.js'))))
    if(local)await local.disconnect()
    else await p.context().setOffline(true)
    await reload()
  }
  for(const [idx,kind] of games.entries()){
    const levels=['easy','normal','hard']
    if(full){
      for(const level of levels)for(const side of [0,1])await match(kind,side,level)
    }else{
      await match(kind,0,levels[idx%3])
      await match(kind,1,levels[(idx+1)%3])
    }
  }
  await click('.game-card.gomoku');await click('.mode:not(.online)')
  await $('.match.gomoku').waitFor();await noHint()
  await cell(112);await noHint()
  await resign();await noHint()
  assert.deepEqual(api,[])
  assert.deepEqual(errors,[])
  console.log('Hints PASS',wk?'WebKit':'Chrome',offline?'offline':'online',fallback?'fallback':'worker',await count())
}catch(e){
  console.log(errors,(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-360))
  await p.screenshot({path:'work/hint-error-'+tag+'.png'}).catch(()=>{})
  throw e
}finally{await local?.disconnect();await browser.close()}
