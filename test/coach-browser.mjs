import {memberBook,readGame,seedGame} from './member-book.mjs'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {chromium,webkit} from 'playwright-core'
import {continueCoach,localTurn,practice,startCoach} from '../lib/local.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {packGame} from '../lib/player/suspended.ts'
import {games,initial,titles} from '../lib/game.ts'
import {pointXY} from '../lib/places.ts'
import {coachKey} from '../lib/coach/session.ts'
import {offlineOrigin} from './offline-origin.mjs'

const has=flag=>process.argv.includes(flag)
const wk=has('webkit'),offline=has('offline'),fallback=has('fallback')
const origin=has('taps')||wk&&offline?await offlineOrigin():undefined
const url=origin?.url||process.argv.find(arg=>/^https?:/.test(arg))||'http://127.0.0.1:8820/'
const remote=new URL(url).hostname!=='127.0.0.1'
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const errors=[]
let p,usingAccount
async function device(account=false){
  if(account)assert(!remote&&url==='http://127.0.0.1:8820/')
  const ctx=await browser.newContext({locale:'ja-JP',viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    deviceScaleFactor:1,serviceWorkers:offline?'allow':'block',
    extraHTTPHeaders:account?{'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'}:{}})
  p=await ctx.newPage()
  usingAccount=account
  if(remote&&wk)await p.route(url+'**',async r=>r.fulfill({response:await r.fetch()}))
  if(!account)await memberBook(p)
  p.setDefaultTimeout(remote?15000:7000)
  p.setDefaultNavigationTimeout(40000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')errors.push('room request')})
  await p.addInitScript(disabled=>{
    window.decisions=[]
    if(disabled){window.Worker=undefined;return}
    window.Worker=class extends Worker{
      constructor(...args){
        super(...args)
        if(String(args[0]).includes('cpu-v1'))this.addEventListener('message',e=>window.decisions.push(e.data))
      }
    }
  },fallback)
  await p.goto(url+(account?'?account=1':''))
  await $(account?'.player-name input':'.lobby').waitFor()
  if(offline){
    await p.evaluate(()=>navigator.serviceWorker.ready.then(()=>true))
    if(origin)await origin.disconnect()
    else await ctx.setOffline(true)
    await p.reload({waitUntil:'domcontentloaded'})
    await $('.lobby').waitFor()
  }
}
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const read=key=>p.evaluate(k=>JSON.parse(testBook.getItem(k)),key)
const cell=i=>'.cell[data-idx="'+i+'"]'
const label=name=>p.getByText(name,{exact:true}).first().waitFor()
const shot=async name=>{
  if(!has('shots'))return
  await p.waitForTimeout(220)
  await p.screenshot({path:'work/coach-'+name+'.png',animations:'disabled',fullPage:true})
}
async function fits(){
  const bad=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.coach-card,.coach-detail,.match,.coach-buttons,.coach-why')]
    .filter(e=>e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.clientWidth,e.scrollWidth]))
  assert.deepEqual(bad,[])
}
async function setup(kind,viaCpu=false){
  await click('.game-card.'+kind)
  assert.equal(await $('.mode:not(.online)').count(),1)
  if(viaCpu)await click('.cpu-entry')
  await click(viaCpu?'.coach-link':'.coach-entry')
  await $('.solo-setup.coach-setup').waitFor()
  assert.equal(await $('.level.easy').getAttribute('aria-pressed'),'true')
  assert.equal(await $('.side-picker button:first-child').getAttribute('aria-pressed'),'true')
  if(kind==='go')assert.equal(await $('.sizes button:first-child').getAttribute('aria-pressed'),'true')
}
async function begin(kind,side=0,level='easy'){
  await setup(kind,!!side)
  if(kind==='go')await shot('setup')
  await fits()
  if(side)await click('.side-picker button:last-child')
  await click('.level.'+level)
  await click('.start-coach')
  if(await $('.replace-game').count())await click('.replace-game')
  await $('.match.coached.'+kind).waitFor()
}
async function home(){
  await click('.match-actions .row .sub:last-child')
  if(await $('dialog .primary').count())await click('dialog .primary')
  await $('.lobby').waitFor()
}
async function first(kind,side=0){
  const moves=kind==='chess'?side?[12,28]:[52,36]:kind==='shogi'?side?[24,33]:[56,47]:[]
  if(!moves.length){await click('.cell.enabled');return}
  await click(cell(moves[0]))
  assert.equal(await $('.coach-card').count(),0)
  await click(cell(moves[1]))
}
// The local account scenario uses the real player API, without memberBook.
// Wait for its first save before comparing the positions around a preview.
async function savedPosition(){
  if(!usingAccount)return p.evaluate(()=>JSON.stringify(testBook))
  assert.equal(url,'http://127.0.0.1:8820/')
  return p.evaluate(async({header,key})=>{
    const get=await fetch('/api/player')
    if(!get.ok)throw new Error('profile '+get.status)
    const {tag}=await get.json()
    const deadline=Date.now()+5000
    do{
      const res=await fetch('/api/player',{method:'POST',headers:{[header]:tag,'Content-Type':'application/json'},
        body:JSON.stringify({op:'load',after:''})})
      if(!res.ok)throw new Error('entries '+res.status)
      const {entries}=await res.json()
      const saved=entries.find(row=>row.key===key)
      if(saved)return JSON.stringify(saved)
      await new Promise(resolve=>setTimeout(resolve,80))
    }while(Date.now()<deadline)
    throw new Error('account practice was not saved')
  },{header:profileHeader,key:coachKey('chess')})
}
async function check(actor,ply,reversed=false,worker=true){
  const card=$('.coach-card[data-actor="'+actor+'"][data-ply="'+ply+'"]')
  await card.waitFor()
  const words=await card.innerText()
  assert(words.includes(actor==='cpu'?'CPUの手':'あなたの手'))
  assert.doesNotMatch(words,/undefined|NaN|[A-Za-z]\d+|[1-9][一二三四五六七八九]/u)
  assert.equal(await $('.cell.enabled,.hint-button,.pass,.consent,.resume-play').count(),0)
  assert.equal(await $('.coach-why').count(),actor==='cpu'?1:0)
  if(worker&&actor==='cpu'&&!fallback){
    const data=await p.evaluate(()=>window.decisions.at(-1))
    assert(data?.move&&data?.method,'worker decision')
    assert.equal(data.method,await card.getAttribute('data-method'))
    if(data.move.to>=0)assert.equal(data.move.to,Number(await $('.review-marks').getAttribute('data-to')))
    if(data.reply&&data.reply.to>=0){
      const old=await savedPosition()
      await click('.coach-read')
      await $('.coach-card[data-example=true]').waitFor()
      assert.equal(data.reply.to,Number(await $('.review-marks').getAttribute('data-to')))
      assert.equal(await $('.cell.enabled').count(),0)
      await fits()
      if(reversed)await shot('reply')
      await click('.coach-read')
      assert.equal(data.move.to,Number(await $('.review-marks').getAttribute('data-to')))
      assert.equal(await savedPosition(),old)
    }else assert.equal(await $('.coach-read').count(),0)
  }
  await fits()
  if(!await $('.review-marks').count())return
  const n=Math.sqrt(await $('.cell').count())
  for(const mark of await $('.coach-card .point-key').all()){
    const i=await mark.getAttribute('data-point')
    const spot=$('[data-spot="'+i+'"]')
    assert.deepEqual([Number(await spot.getAttribute('data-x')),Number(await spot.getAttribute('data-y'))],pointXY(Number(i),n,reversed))
  }
  const button=$('.coach-card .point-key').first()
  await button.focus()
  await p.keyboard.press('Enter')
  assert.equal(await $('.board-spots').getAttribute('data-focus'),await button.getAttribute('data-point'))
  await p.keyboard.press('Escape')
  assert.equal(await $('.board-spots').getAttribute('data-focus'),null)
  await click('.coach-back')
  assert.equal(await $('.coach-back').getAttribute('aria-pressed'),'true')
  const target=$(cell(await $('.review-marks').getAttribute('data-to')))
  assert.equal(await target.getAttribute('aria-disabled'),'true')
  await target.click({force:true})
  assert.equal(await card.count(),1)
  await click('.coach-back')
  assert.equal(await $('.coach-back').getAttribute('aria-pressed'),'false')
}
async function matrix(){
  for(const kind of games){
    for(const side of has('short')?[0]:[0,1]){
      const flip=side===1&&(kind==='chess'||kind==='shogi')
      await begin(kind,side,side?'normal':'easy')
      if(side){
        await check('cpu',1,flip)
        assert(await $('.match-actions .row button:first-child').isDisabled())
        await click('.coach-next')
      }
      await label('あなたの番')
      if(kind==='chess'&&!side){
        await click('.hint-button')
        await $('.hint-card').waitFor()
      }
      await first(kind,side)
      await check('human',side+1,flip)
      if(!side)await shot(kind+'-self')
      if(kind==='chess'&&!side)await p.waitForTimeout(840)
      const data=await read(coachKey(kind))
      assert(data.coach.paused&&!data.coach.method)
      assert.equal(data.line.steps.length,side+1)
      await $('.coach-next').evaluate(el=>{el.click();el.click()})
      await check('cpu',side+2,flip)
      if(!side)await shot(kind+'-cpu')
      if(kind==='shogi'&&side){
        for(const [width,height] of [[320,568],[844,390],[1280,800],[390,844]]){
          await p.setViewportSize({width,height})
          await fits()
          await shot('shogi-'+width)
        }
      }
      await click('.coach-next')
      await label('あなたの番')
      await click('.match-actions .row button:first-child')
      await label(side+'手')
      assert.equal(await $('.coach-card').count(),0)
      await home()
    }
    console.log(kind,'coach PASS')
  }
}

async function suspended(){
  await device()
  const kind='go',key=coachKey(kind),plain='banbiyori-cpu-v1-go',fromLine='banbiyori-practice-v1-go'
  const practiceGame=practice(initial(kind,13),{human:0,level:'normal'})
  await seedGame(p,fromLine,practiceGame)
  await p.reload()
  await click('.game-card.go');await click('.cpu-entry')
  await click('.level.hard');await click('.side-picker button:last-child');await click('.sizes button:last-child')
  await click('.start-cpu')
  await label('あなたの番')
  assert.equal(await $('.coach-card').count(),0)
  await home()
  const normal=await readGame(p,plain)
  assert.equal(normal.pos.go.n,19)
  await begin(kind)
  await click(cell(0));await check('human',1)
  await click('.board-tools .link')
  await $('dialog[open]').waitFor()
  await p.waitForTimeout(600)
  await click('dialog .icon')
  const paused=await read(key)
  assert.equal(paused.size,9)
  assert.equal(paused.coach.paused,true)
  await p.reload({waitUntil:'domcontentloaded'})
  await $('.coach-continue').waitFor()
  const saves=await $('.solo-continue').allTextContents()
  assert.equal(new Set(saves).size,3)
  for(const item of ['CPU対戦','練習','解説付き練習'])assert(saves.some(s=>s.startsWith(titles[kind]+'・'+item+'を再開')))
  await click('.coach-continue')
  await check('human',1)
  await click('.coach-next')
  await check('cpu',2)
  const cpuWords=await $('.coach-summary').innerText()
  await home()
  await setup(kind)
  await click('.start-coach')
  assert.match(await $('dialog').innerText(),/解説付き練習.*上書き/)
  await click('dialog .row .sub')
  await click('.resume-cpu')
  await check('cpu',2,false,false)
  assert.equal(await $('.coach-summary').innerText(),cpuWords)
  await click('.coach-next')
  await label('あなたの番')
  await click('.pass');await check('human',3)
  await click('.coach-next');await check('cpu',4)
  await label('地の確認へ')
  await click('.coach-next')
  await click(cell(0));await $('.dead-mark').waitFor()
  assert.match(await $('.state').innerText(),/死に石に指定/)
  await click(cell(0))
  await click('.resume-play')
  await check('human',4)
  await label('対局を再開')
  await click('.coach-next');await check('cpu',5)
  await click('.coach-next');await click('.pass');await check('human',6)
  await click('.coach-next');await check('cpu',7)
  await click('.coach-next')
  await click('.consent')
  await check('human',7)
  await $('.change-level').waitFor()
  assert.equal(await $('.coach-next').count(),0)
  assert.equal(await read(key),null)
  await shot('go-final')
  await click('.change-level')
  await $('.coach-setup').waitFor()
  await click('.start-coach')
  await label('あなたの番')
  assert.equal(await $('.cell').count(),81)
  await home()
  assert.deepEqual(await readGame(p,plain),normal)
  assert.deepEqual(await read(fromLine),JSON.parse(packGame(practiceGame)))
  assert.deepEqual(await read('banbiyori-settings-v1-go'),normal.cpu)
  await click('.game-card.go');await click('.cpu-entry')
  assert.equal(await $('.level.hard').getAttribute('aria-pressed'),'true')
  assert.equal(await $('.side-picker button:last-child').getAttribute('aria-pressed'),'true')
  await click('.resume-cpu')
  assert.equal(await $('.cell').count(),361)
  await home()
  await click('.practice-continue')
  assert.equal(await $('.cell').count(),169)
  await home()
  const rows=await p.evaluate(()=>Object.entries(testBook).flatMap(([k,v])=>k.startsWith('banbiyori-result-v1-')?[JSON.parse(v)]:[]))
  assert.deepEqual(rows.map(r=>[r.id,r.mode,r.kind,r.level]),[[paused.id,'practice',kind,'easy']])
  await p.context().close()
  console.log('Go scoring, resume, all 3 saves, settings, result isolation PASS')
}

async function delays(){
  await device()
  await p.evaluate(()=>{
    const W=window.Worker
    window.responses=[]
    window.Worker=class extends W{
      postMessage(data){
        if(!data.coach)return super.postMessage(data)
        // Deliver after cancellation even if the worker was terminated.
        const send=this.onmessage
        window.responses.push(()=>send({data:{move:{to:112},method:'center'}}))
      }
    }
  })
  await begin('gomoku',1,'hard')
  await p.waitForFunction(()=>window.responses.length===1)
  await click('.board-tools .link')
  await p.evaluate(()=>window.responses[0]())
  await p.waitForTimeout(600)
  assert.equal(await $('.coach-card').count(),0)
  await click('dialog .icon')
  await p.waitForFunction(()=>window.responses.length===2)
  await p.evaluate(()=>{window.responses[1]();window.responses[1]()})
  await check('cpu',1,false,false)
  await click('.coach-next')
  await first('gomoku',1)
  await check('human',2)
  await click('.coach-next')
  await p.waitForFunction(()=>window.responses.length===3)
  await click('.match-actions .row button:first-child')
  await p.evaluate(()=>window.responses[2]())
  await p.waitForTimeout(600)
  await label('あなたの番')
  assert.equal((await read(coachKey('gomoku'))).line.steps.length,1)
  await first('gomoku',1)
  await click('.coach-next')
  await p.waitForFunction(()=>window.responses.length===4)
  await home()
  await p.evaluate(()=>window.responses[3]())
  await p.waitForTimeout(600)
  await $('.lobby').waitFor()
  await p.evaluate(()=>{
    const W=window.Worker
    window.Worker=class extends W{
      postMessage(data){
        if(!data.coach)return super.postMessage(data)
        // A cached old worker sends an action, then an invalid late decision.
        const send=this.onmessage
        send({data:{to:32}})
        send({data:{move:{to:32},method:'only'}})
      }
    }
  })
  await click('.coach-continue')
  await check('cpu',3,false,false)
  assert.notEqual(await $('.coach-card').getAttribute('data-method'),'only')
  await click('.match-actions .row button:nth-child(2)')
  await click('dialog .danger')
  await label('投了')
  assert.equal(await $('.coach-card').count(),0)
  await click('.match-actions > button.primary')
  await check('cpu',1,false,false)
  await p.context().close()
  console.log('delay, repeat, obsolete worker, undo, leave, resign and rematch PASS')
}

async function repeatedTaps(){
  const pass={control:'pass',to:-1}
  const go=localTurn(continueCoach(localTurn(startCoach('go',9,{level:'easy',human:0}),pass)),pass,true,'answerPass')
  const five=localTurn(startCoach('gomoku',undefined,{level:'normal',human:1}),{to:112},true,'center')
  const states=[]
  for(const [game,width,height] of [[go,360,720],[five,320,480]]){
    await device()
    await p.setViewportSize({width,height})
    const key=coachKey(game.pos.kind)
    await p.evaluate(([k,v])=>testBook.setItem(k,v),[key,packGame(game)])
    await p.reload({waitUntil:'domcontentloaded'})
    await click('.coach-continue')
    const next=$('.coach-next')
    await next.waitFor()
    await next.scrollIntoViewIfNeeded()
    await p.waitForTimeout(120)
    // A second physical tap hits the control that replaced the button.
    // Dispatching two events on one DOM element misses this case.
    const rect=await next.boundingBox()
    const x=rect.x+rect.width/2,y=rect.y+rect.height/2
    await p.touchscreen.tap(x,y)
    await p.waitForTimeout(100)
    await p.touchscreen.tap(x,y)
    await p.waitForTimeout(120)
    const saved=await read(key)
    states.push([await $('.consent,.hint-button').count(),await $('.coach-card,.change-level').count(),saved?.line.steps.length])
    if(game===go){
      await p.waitForTimeout(450)
      await $('.consent').tap()
      await $('.change-level').waitFor()
    }else{
      await $('.cell.enabled').first().focus()
      await p.keyboard.press('Enter')
      await $('.coach-card[data-actor=human][data-ply="2"]').waitFor()
    }
    await p.context().close()
  }
  assert.deepEqual(states,[[1,0,2],[1,0,1]])
  console.log('repeated tap after the coach cannot end Go or play Gomoku PASS')
}

async function endings(){
  await device()
  async function load(kind,steps,human=0){
    const game=startCoach(kind,undefined,{human,level:'easy'})
    game.line.steps=steps.map(([from,to])=>to===undefined?{to:from}:{from,to})
    await p.evaluate(([key,value])=>testBook.setItem(key,value),[coachKey(kind),packGame(game)])
    await p.reload({waitUntil:'domcontentloaded'})
    await $('.coach-continue').filter({hasText:titles[kind]}).click()
    await $('.match.coached').waitFor()
  }
  const pairs=[[112],[0],[111],[2],[113],[4],[114],[6]]
  await load('gomoku',pairs)
  await $(cell(111)).focus()
  await p.keyboard.press('ArrowLeft')
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.idx),'110')
  await p.keyboard.press('Enter')
  await check('human',9)
  await label('あなたの勝ち')
  assert.equal(await $('.coach-next').count(),0)
  await shot('winner')
  await home()
  await load('gomoku',pairs,1)
  await check('cpu',9)
  assert.match(await $('.coach-why').innerText(),/勝てる/)
  assert.equal(await $('.coach-next').count(),0)
  await home()
  await load('shogi',[[56,47],[24,33]])
  await click(cell(64));await click(cell(16))
  await $('.shogi-choice').waitFor()
  assert.equal(await $('.coach-card').count(),0)
  await click('.shogi-choice .primary')
  await check('human',3)
  assert.match(await $('.coach-detail').innerText(),/持ち駒.*馬/)
  await home()
  await load('chess',[[48,32],[15,31],[32,24],[31,39],[24,16],[39,47],[16,9],[47,54]])
  await click(cell(9));await click(cell(0))
  await $('.promote').waitFor()
  assert.equal(await $('.coach-card').count(),0)
  await click('.promote button:last-child')
  await check('human',9)
  assert.match(await $('.coach-detail').innerText(),/ナイト.*昇格/)
  await shot('promotion')
  await home()
  await setup('go')
  await click('.sizes button:last-child')
  await click('.start-coach')
  await click(cell(180))
  await $('.confirm-point button').waitFor()
  assert.equal(await $('.coach-card').count(),0)
  await click('.confirm-point button')
  await check('human',1)
  assert.equal(await $('.cell').count(),361)
  await p.context().close()
  console.log('final human and CPU move, keyboard, promotion choice and 19-line Go PASS')
}

async function account(){
  await device(true)
  await $('.player-name input').fill('解説練習')
  await click('.player-submit')
  await $('.player-button.personal').waitFor()
  await begin('chess',1,'hard')
  await check('cpu',1,true)
  assert.equal(await $('.coach-read').count(),1)
  const summary=await $('.coach-card').innerText()
  await home()
  await $('.player-button i[data-status=saved]').waitFor({state:'attached'})
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),coachKey('chess')),null)
  await p.reload({waitUntil:'domcontentloaded'})
  await $('.player-button.personal').waitFor()
  await click('.coach-continue')
  await check('cpu',1,true,false)
  assert.equal(await $('.coach-card').innerText(),summary)
  await p.context().close()
  console.log('signed player pause and resume, guest isolation PASS')
}

try{
  if(has('taps'))await repeatedTaps()
  else if(has('endings'))await endings()
  else if(has('accounts'))await account()
  else if(!has('extra')){
    await device()
    await matrix()
    await p.context().close()
  }
  if(!remote&&!offline&&!fallback&&!has('short')&&!has('matrix')&&!has('accounts')&&!has('taps')&&!has('endings')){
    await suspended()
    await delays()
    await repeatedTaps()
    await endings()
    await account()
  }
  assert.deepEqual(errors,[])
  console.log(wk?'WebKit':'Chrome',offline?'offline':'online',fallback?'fallback':'worker','PASS')
}catch(e){
  console.log(errors,(await $('body').innerText({timeout:800}).catch(()=>'-')).slice(-390))
  await p.screenshot({path:'work/coach-error-'+(wk?'wk':'chrome')+'.png',fullPage:true}).catch(()=>{})
  throw e
}finally{
  await origin?.disconnect()
  await browser.close()
}
