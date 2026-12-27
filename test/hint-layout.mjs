import {memberBook,seedGame} from './member-book.mjs'
import assert from 'node:assert/strict'
import {checkPlaces,checkReason} from './places-check.mjs'
import {hintPlaces} from '../lib/places.ts'
import {chromium,webkit,devices} from 'playwright-core'
import {start,localTurn,practice} from '../lib/local.ts'
import {suggest} from '../lib/hint/suggest.ts'
import {hintName} from '../lib/hint/types.ts'

const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},isMobile:true,viewport:{width:390,height:844},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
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

const cases=[
  line('shogi',shogi.slice(0,-1)),line('shogi',shogi.slice(0,2)),
  line('chess',[[53,45],[12,28],[54,38]]),line('chess',[[52,36],[12,28],[59,31],[14,22]]),
  line('go',[1,0,58],19),line('go',[1,0,48],13),
  line('gomoku',[112,127,111,126,113,128]),line('reversi',[19,18,17,9])
]
const sizes=[[320,640],[360,740],[390,844],[430,932],[765,1024],[844,390],[1360,900]]
const issues=[],layout=[]
const cell=i=>click('main .cell.enabled[data-idx="'+i+'"]')
const saved=()=>p.evaluate(()=>JSON.stringify(testBook))
async function measure(name,dialog){
  for(const [width,height] of wk?[[375,812],[844,390]]:sizes){
    await p.setViewportSize({width,height})
    // WebKit may update the CSS viewport a few frames after resizing a
    // mobile context, especially with an open dialog and SVG pieces.
    await p.waitForFunction(([w,h])=>innerWidth===w&&innerHeight===h,[width,height])
    await p.waitForTimeout(240)
    // A screenshot requests an actual paint in headless WebKit. Until then
    // orientation media queries may still resolve to the previous viewport.
    if(wk)await p.screenshot()
    assert.equal(await p.evaluate(()=>matchMedia('(orientation: landscape)').matches),width>height)
    const metrics=await p.evaluate(dialog=>{
      const root=document.querySelector(dialog?'dialog.hint-dialog':'main.match')
      const items='button:not(.cell),.hint-card,.hint-row,.hint-reason,.hint-line,.hint-steps,.hint-view-info,.game-info,.turn-row,.tray,.game-layout,.board-frame,.match-actions'
      const broken=Array.from(root.querySelectorAll(items)).filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+3).map(el=>el.className)
      const frame=root.querySelector('.board-frame').getBoundingClientRect()
      const off=dialog?root.scrollHeight-root.clientHeight:root.getBoundingClientRect().bottom-innerHeight
      const dims=dialog?0:root.querySelector('.hint-card').getBoundingClientRect().top
      return {broken,skew:Math.round(Math.abs(frame.width-frame.height)),horiz:Math.max(document.documentElement.scrollWidth-innerWidth,root.scrollWidth-root.clientWidth),off:Math.ceil(off),card:dims?Math.round(dims):0,board:Math.round(frame.bottom-innerHeight)}
    },dialog)
    const label=name+'-'+width+(dialog?'-preview':'')
    if(metrics.horiz>2||metrics.broken.length||metrics.skew>2||dialog&&metrics.off>32)issues.push([label,metrics])
    if(metrics.off>0)layout.push([label,metrics.off,metrics.board])
    if(process.argv.includes('shots'))await p.screenshot({path:'work/hint-layout-'+(wk?'wk-':'')+label+'.png'})
  }
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  if(wk&&!base.startsWith('https:'))await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
  for(const t of cases){
    const pos=t.pos,kind=pos.kind,advice=suggest(pos)
    const key='banbiyori-practice-v1-'+kind
    const value=practice(pos,{human:pos.turn,level:'hard'})
    await p.evaluate(()=>{
      for(const k of Object.keys(testBook))if(k.startsWith('banbiyori-practice-v1-'))testBook.removeItem(k)
    })
    await seedGame(p,key,{...value,updated:Date.now()})
    await p.setViewportSize({width:390,height:844})
    await p.reload({waitUntil:'domcontentloaded'})
    await click('.practice-continue')
    await $('.match.solo.'+kind).waitFor()
    const before=await saved()
    await click('.hint-button:enabled')
    await $('.hint-card').waitFor()
    const name=kind+'-'+(pos.go?.n||pos.ply)
    assert.equal(await $('.hint-move').getAttribute('title'),hintName(pos,advice.move))
    await checkReason(p,pos,advice)
    await checkPlaces(p,'main.match','.hint-card',hintPlaces(pos,advice))
    if(advice.move.drop){
      const icon=$('.tray.mine [data-suggested=true]')
      assert.equal(await icon.getAttribute('data-drop'),advice.move.drop)
      assert.equal(await icon.getAttribute('aria-pressed'),'false')
    }
    if(!wk){
      await p.setViewportSize({width:320,height:640})
      await click('.hint-button')
      await p.evaluate(()=>window.scrollTo(0,0))
      await click('.hint-button');await $('.hint-card').waitFor()
      const top=(await $('.turn-row').boundingBox()).y
      const lower=await $('.japan-stage,main>.game-layout>.board-frame').boundingBox()
      assert.ok(top>=-1&&lower.y+lower.height<=641,name+' must keep the explanation and playing area in view')
    }
    await measure(name,false)
    if(process.argv.includes('shots')){
      await p.setViewportSize({width:390,height:844})
      await $('.hint-card button.point-key').last().click()
      await p.waitForTimeout(320)
      await p.screenshot({path:'work/places-'+name+'-'+(wk?'wk':'ch')+'.png'})
      await $('.hint-card button.point-key').last().click()
    }
    await click('.hint-link')
    await $('.hint-view').waitFor()
    await measure(name,true)
    if(kind==='gomoku'){
      assert.equal(await $('.hint-steps button').count(),4)
      await click('.hint-steps button:last-child')
      await $('.hint-line').getByText('五目達成').waitFor()
      assert.equal(await $('.hint-dialog .winning').count(),5)
    }
    await p.keyboard.press('Escape')
    await $('.hint-dialog').waitFor({state:'detached'})
    assert.equal(await saved(),before)
    const a=advice.move
    if(a.drop)await click('.tray.mine [data-suggested=true]')
    else if(a.from!==undefined)await cell(a.from)
    if(pos.go){
      await cell(a.to)
      assert.ok(await $('.confirm-point .primary').isEnabled())
      assert.equal(await $('.confirm-point span').innerText(),'青い輪の場所を選択中')
      assert.equal(await $('.cell.aim').getAttribute('data-idx'),String(a.to))
      if(process.argv.includes('shots'))await p.screenshot({path:'work/places-aim-'+pos.go.n+'-'+(wk?'wk':'ch')+'.png'})
      assert.equal(await saved(),before)
      await click('.confirm-point .primary')
    }else await cell(a.to)
    if(a.promotion)await click('.shogi-choice .primary')
    await $('.hint-card').waitFor({state:'detached'})
    if(a.drop||pos.check===undefined&&kind==='chess'&&pos.ply===3){
      await $('.result-link').waitFor()
      assert.equal(await $('.hint-button').count(),0)
      assert.match(await $('.turn-row h2').innerText(),/あなたの勝ち/)
    }else{
      await $('.hint-button:enabled').waitFor()
      const practice=await p.evaluate(key=>JSON.parse(testBook.getItem(key)),key)
      assert.equal(practice.line.steps[0].to,a.to)
    }
  }
  console.log('Scrolled beyond fold (name, total px, board px)',JSON.stringify(layout))
  assert.deepEqual(errors,[])
  assert.deepEqual(api,[])
  assert.deepEqual(issues,[])
  console.log('Practice hints and layout PASS',wk?'WebKit':'Chrome')
}catch(e){
  console.log(errors,issues,(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-250))
  await p.screenshot({path:'work/hint-layout-error-'+(wk?'wk':'ch')+'.png'}).catch(()=>{})
  throw e
}finally{await browser.close()}
