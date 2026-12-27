import {memberBook} from './member-book.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
import {start,localTurn,surrender,practice} from '../lib/local.ts'
import {localResult} from '../lib/results.ts'
import {replayPositions} from '../lib/replay.ts'

const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:375,height:812},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
await memberBook(p)
p.setDefaultTimeout(15000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const shogi=[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],{drop:'g',to:13}]
const line=(kind,moves,n)=>moves.reduce((t,a)=>localTurn(t,typeof a==='number'?{to:a}:Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a),start(kind,n))
const pass={to:-1,control:'pass'},accept={to:-1,control:'accept'}
const played=[
  line('shogi',shogi),line('chess',[[53,45],[12,28],[54,38],[3,39]]),
  line('go',[1,0,19,33,20,46,pass,pass,{to:33,control:'mark'},accept,accept],19),
  line('gomoku',[112,127,111,126,113,128,114,129,110]),
  surrender(line('reversi',[19,18,17,9,1]))
]
const entries=played.map((t,i)=>localResult({...t,cpu:{level:['normal','hard','easy'][i%3],human:[1,0,1,1,0][i]}},Date.now()-i*90500000))
entries.push(localResult(surrender(practice(replayPositions(entries[0])[3],{human:1,level:'hard'}))))
entries.push({...localResult(surrender(start('reversi',undefined,{human:0,level:'easy'})),Date.now()-500000000),line:undefined})
const issues=[]
async function shot(name,width=390,height=844){
  await p.setViewportSize({width,height})
  await p.waitForTimeout(280)
  const metrics=await p.evaluate(()=>{
    const dialog=Array.from(document.querySelectorAll('dialog[open]')).at(-1)
    const overflow=Array.from(dialog.querySelectorAll('button:not(.cell),.practice-start,.replay-view,.move-name,.replay-count,.replay-meta,.replay-option,.review-view,.review-nav,.review-card,.review-seat,.review-filter,.tray,.replay-player,.past-game,.past-info,.record-view,.result-modes,.board-frame')).filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+2).map(e=>e.className)
    const dims=dialog.querySelector('.board-frame')?.getBoundingClientRect()
    return {overflow,extra:dialog.scrollHeight-dialog.clientHeight,horiz:dialog.scrollWidth-dialog.clientWidth,skew:dims?Math.abs(dims.width-dims.height):0}
  })
  if(metrics.horiz>2||metrics.overflow.length||metrics.skew>2||(!name.startsWith('log')&&metrics.extra>45))issues.push([name,metrics])
  console.log(name,metrics.extra)
  await p.screenshot({path:'work/analysis-'+(wk?'ios-':'')+name+'.png'})
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  await p.evaluate(rows=>{for(const r of rows)testBook.setItem('banbiyori-result-v1-'+r.id,JSON.stringify(r))},entries)
  await p.reload({waitUntil:'domcontentloaded'})
  await click('.results-open');await $('.play-record').first().waitFor()
  assert.equal(await $('.play-record').count(),5)
  await $('.past-game').last().scrollIntoViewIfNeeded()

  await shot('log')
  if(!wk)await shot('log-small',320,640)
  for(const kind of ['chess','shogi','go','gomoku','reversi']){
    await click('.past-game.'+kind+' .inspect-record')
    await $('.review-nav').waitFor()
    await shot(kind)
    if(!wk){
      if(kind==='chess'||kind==='shogi')for(const [w,h] of [[320,640],[360,740],[375,812],[430,930],[765,1024],[844,390],[1360,900]])await shot(kind+'-'+w,w,h)
      else await shot(kind+'-320',320,640)
    }
    if(await $('.review-card.better').count()){await click('.review-card.better .review-select');await shot(kind+'-choice')}
    await click('.review-filter button:last-child')
    await $('.review-move select').selectOption({index:0})
    await shot(kind+'-all')
    await click('.replay-dialog > .modal-panel > .modal-head .icon')
  }
  assert.deepEqual(api,[])
  assert.deepEqual(errors,[])
  assert.deepEqual(issues,[])
  console.log('CPU analysis layout PASS')
}catch(e){
  console.log(errors,issues,(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-220))
  throw e
}finally{await browser.close()}
