import {memberBook} from './member-book.mjs'
import {packGame} from '../lib/player/suspended.ts'
import {chromium,webkit} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {courses} from '../lib/tutorial/courses.ts'
import {start,localTurn} from '../lib/local.ts'
import {games,play,sideName,titles} from '../lib/game.ts'
import {shogiPromotion} from '../lib/shogi.ts'
import {tutorialPrefix} from '../lib/tutorial/progress.ts'

const url='http://127.0.0.1:8820/'
const has=option=>process.argv.includes(option)
const wk=has('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const errors=[]
async function device(account=false,offline=false){
  const ctx=await browser.newContext({locale:'ja-JP',viewport:{width:390,height:844},
    deviceScaleFactor:1,hasTouch:true,isMobile:true,serviceWorkers:offline?'allow':'block',
    extraHTTPHeaders:account?{'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'}:{}})
  await ctx.route('**/*',r=>r.request().url().startsWith(url)?r.continue():r.abort())
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(6500)
  p.setDefaultNavigationTimeout(30000)
  return p
}
const click=(p,sel)=>p.locator(sel).click()
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const shot=async(p,label)=>{
  if(!has('shots'))return
  await p.waitForTimeout(270)
  await p.screenshot({path:'work/tutorial-'+label+'.png',animations:'disabled'})
}
async function enter(p,kind){
  await p.locator('.tutorial-open').focus()
  await p.keyboard.press('Enter')
  await click(p,'[data-course="'+kind+'"]')
  await p.locator('.tutorial-index').waitFor()
}
const step=(p,id)=>click(p,'[data-lesson="'+id+'"]')
const cell=i=>'.tutorial-board [data-idx="'+i+'"]'
const tap=(p,i)=>click(p,cell(i))
const progress=(p,kind)=>p.evaluate(key=>JSON.parse((window.testBook??localStorage).getItem(key)||'[]'),tutorialPrefix+kind)

async function solve(p,l,details=false){
  const key=l.pos.kind+'-'+l.id
  await p.locator('[data-tutorial-id="'+l.id+'"]').waitFor()
  assert.equal(await p.locator('.tutorial-result').count(),0,key)
  if(details)await shot(p,key)
  if(l.choices){
    const bad=l.choices.findIndex(c=>c.reason)
    await click(p,'[data-choice="'+bad+'"]')
    assert.equal(await p.locator('.tutorial-error').textContent(),l.choices[bad].reason,key)
    await click(p,'[data-choice="'+l.choices.findIndex(c=>!c.reason)+'"]')
  }else{
    const a=l.answers.at(-1)
    if(l.solo){
      assert.equal(await p.locator('.tutorial-target').count(),0)
      await button(p,'ヒント').click()
      if(details)await shot(p,key+'-hint')
    }
    if(a.control&&a.control!=='mark'){
      await click(p,'[data-control="'+a.control+'"]')
    }else{
      if(a.drop)await click(p,'[data-drop="'+a.drop+'"]')
      if(a.from!==undefined)await tap(p,a.from)
      assert.ok(await p.locator(cell(a.to)+' .tutorial-target').isVisible(),key+' destination')
      if(details&&a.from!==undefined)await shot(p,key+'-selected')
      await tap(p,a.to)
      if(a.promotion||a.from!==undefined&&l.pos.shogi&&shogiPromotion(l.pos,a.from,a.to)==='choice'){
        if(details)await shot(p,key+'-options')
        await click(p,'[data-promotion="'+(a.promotion||'')+'"]')
      }
    }
  }
  assert.equal(await p.locator('.tutorial-result p').textContent(),l.success,key)
  assert.ok(await p.locator('.tutorial-next').isEnabled(),key)
  if(l.answers){
    const after=play(l.pos,l.answers.at(-1))
    const label=after.outcome?'終局':after.go?.review?'地の確認':sideName(after.kind,after.turn)+'の番'
    assert.ok((await p.locator('.tutorial-meta').textContent()).includes(label),key+' '+label)
    assert.equal(await p.locator('.tutorial-board .cell.enabled').count(),0)
    if(l.id==='dead'){
      await p.locator(cell(0)).press('Enter')
      assert.equal(await p.locator('.tutorial-board .dead-mark').count(),2)
    }
  }
  if(details)await shot(p,key+'-solved')
}
async function complete(){
  const p=await device()
  await memberBook(p)
  await p.goto(url)
  await p.locator('.game-card').first().waitFor()
  assert.equal(await button(p,'チュートリアル').count(),1,'ホームからの入口')
  await shot(p,'home')
  for(const kind of games){
    await button(p,titles[kind]).click()
    await button(p.locator('dialog[open]'),'チュートリアル').click()
    assert.equal(await p.locator('[data-lesson]').count(),courses[kind].length)
    await button(p,'閉じる').click()
    await enter(p,kind)
    await click(p,'.tutorial-start')
    for(const l of courses[kind]){
      await solve(p,l,['first','mate','promote','accept','dead','win'].includes(l.id))
      await click(p,'.tutorial-next')
    }
    await p.locator('.tutorial-summary').waitFor()
    assert.deepEqual(await progress(p,kind),courses[kind].map(l=>l.id))
    await click(p,'.tutorial-play')
    assert.equal(await p.locator('dialog[open]').getAttribute('aria-label'),titles[kind])
    await button(p,'閉じる').click()
    console.log(kind,courses[kind].length,'completed')
  }
  await p.context().close()
}

async function viewports(p,name){
  const failures=[]
  for(const [width,height] of [[320,568],[360,700],[390,844],[440,850],[640,390],[735,420],[820,620],[990,748],[1050,760],[1190,850],[1280,880],[1440,960]]){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    const issues=await p.evaluate(()=>{
      const dialog=document.querySelector('dialog[open]')
      const root=dialog||document.body
      const issues=[]
      if(root.scrollWidth>root.clientWidth+1)issues.push(['scrollWidth',root.scrollWidth,root.clientWidth])
      for(const el of root.querySelectorAll('button:not(.cell),.board-frame,.tutorial-content,.tutorial-answer,.tutorial-banner,.tutorial-task,.tutorial-nav,.lobby-heading')){
        const r=el.getBoundingClientRect()
        if(!r.width)continue
        if(r.left<-1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+2)issues.push([el.className,r.left,r.right,el.scrollWidth-el.clientWidth])
        if(el.tagName==='BUTTON'&&(r.height<35||r.width<27))issues.push([el.className,r.height])
      }
      return issues
    })
    if(issues.length)failures.push([name,width,issues])
    if([320,390,1280].includes(width))await shot(p,name+'-'+width)
  }
  if(failures.length)console.log(JSON.stringify(failures).slice(0,1300))
  return failures.length
}
async function layout(){
  const p=await device()
  await p.goto(url)
  await p.locator('.tutorial-open').waitFor()
  let failures=await viewports(p,'lobby')
  await click(p,'.tutorial-open')
  failures+=await viewports(p,'courses')
  await click(p,'[data-course=shogi]')
  failures+=await viewports(p,'index')
  await step(p,'first')
  failures+=await viewports(p,'start')
  await button(p,'目次').click()
  await step(p,'pawn-mate')
  failures+=await viewports(p,'rules')
  await button(p,'閉じる').click()
  await enter(p,'go')
  await step(p,'dead')
  failures+=await viewports(p,'mark')
  await p.setViewportSize({width:390,height:844})
  await tap(p,1)
  await p.waitForTimeout(230)
  const bottom=await p.locator('.tutorial-next').evaluate(el=>el.closest('dialog').getBoundingClientRect().bottom-el.getBoundingClientRect().bottom)
  assert.ok(bottom>=-1,'Next action clipped by '+(-bottom))
  assert.equal(failures,0)
  await p.context().close()
  console.log('12 sizes × 6 screens checked')
}
async function practice(){
  const p=await device()
  await memberBook(p)
  await p.goto(url)
  const prior=packGame(localTurn(start('reversi'),{to:19}))
  await p.evaluate(game=>{testBook.setItem('banbiyori-local-v1',game);localStorage.setItem('banbiyori-audio','off')},prior)
  await p.reload()
  await p.locator('.resumes').waitFor()
  await button(p,'設定').click()
  assert.equal(await p.getByRole('switch',{name:'効果音'}).getAttribute('aria-checked'),'false')
  await button(p,'閉じる').click()
  await enter(p,'chess')
  await step(p,'first')
  await tap(p,48)
  await tap(p,40)
  assert.match(await p.locator('.tutorial-error').textContent(),/選べます/)
  assert.deepEqual(await progress(p,'chess'),[])
  await button(p,'やり直す').click()
  await p.locator(cell(52)).focus()
  await p.keyboard.press('Enter')
  await p.keyboard.press('ArrowUp')
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.idx),'44')
  await p.keyboard.press('Enter')
  await p.locator('.tutorial-result').waitFor()
  assert.ok(await p.locator(cell(44)).isDisabled())
  await p.keyboard.press('Enter')
  await button(p,'やり直す').click()
  assert.ok(await p.locator('.tutorial-next').isDisabled())
  assert.deepEqual(await progress(p,'chess'),['first'])
  await p.keyboard.press('Escape')
  await p.locator('dialog[open]').waitFor({state:'hidden'})
  assert.ok(await p.locator('.tutorial-open').evaluate(el=>el===document.activeElement),'focus after Escape')
  await p.reload()
  await enter(p,'chess')
  await click(p,'.tutorial-start')
  await p.locator('[data-tutorial-id=goal]').waitFor()
  await button(p,'前へ').click()
  await p.locator('[data-tutorial-id=first]').waitFor()
  await button(p,'目次').click()
  await step(p,'promote')
  await tap(p,8)
  await tap(p,0)
  await click(p,'[data-promotion=n]')
  await p.locator('.tutorial-error').waitFor()
  assert.equal(await p.locator(cell(8)+' .man').count(),1)
  await tap(p,0)
  await click(p,'[data-promotion=q]')
  await p.locator('.tutorial-result').waitFor()
  await button(p,'閉じる').click()
  await enter(p,'reversi')
  await step(p,'pass')
  await solve(p,courses.reversi[2])
  await click(p,'.tutorial-next')
  await button(p,'残りの問題へ').click()
  await p.locator(cell(19)).dblclick()
  await p.locator('.tutorial-result').waitFor()
  assert.deepEqual(await progress(p,'reversi'),['pass','first'])
  await click(p,'.tutorial-next')
  await solve(p,courses.reversi[1])
  await button(p,'まとめへ').click()
  await button(p,'目次に戻る').click()
  await button(p,'最初から復習する').click()
  await solve(p,courses.reversi[0])
  await click(p,'.tutorial-next')
  await p.locator('[data-tutorial-id=diagonal]').waitFor()
  await button(p,'閉じる').click()
  assert.equal(await p.evaluate(()=>testBook.getItem('banbiyori-local-v1')),prior)
  assert.equal(await p.locator('.resumes').count(),1)
  assert.deepEqual(await p.evaluate(prefix=>Object.keys(testBook).filter(k=>!k.startsWith(prefix)).sort(),tutorialPrefix),
    ['banbiyori-local-v1'])
  assert.equal(await p.evaluate(()=>localStorage.getItem('banbiyori-audio')),'off')
  await click(p,'.resumes button')
  await p.locator('.board-frame.reversi').waitFor()
  assert.equal(await p.locator('.tutorial-open').count(),0)
  await p.context().close()
  console.log('keyboard, retry, replay, order, resume and record isolation OK')
}
async function denied(){
  const p=await device()
  await p.addInitScript(prefix=>{
    const original=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith(prefix))throw new DOMException('quota','QuotaExceededError')
      return original.call(this,k,v)
    }
  },tutorialPrefix)
  await p.goto(url)
  await enter(p,'go')
  await step(p,'first')
  await solve(p,courses.go[0])
  assert.equal(await p.locator('.tutorial-sync[role=status]').count(),0)
  await button(p,'閉じる').click()
  await enter(p,'go')
  assert.equal(await p.locator('.tutorial-row.finished').count(),0)
  assert.deepEqual(await progress(p,'go'),[])
  await p.context().close()
  console.log('guests can complete lessons without saving even if storage is disabled')
}

async function accounts(){
  const p=await device(true)
  await p.goto(url)
  await p.evaluate(k=>localStorage.setItem(k,'["double"]'),tutorialPrefix+'chess')
  await p.goto(url+'?account=1')
  await p.locator('.player-name input').fill('学習者')
  await click(p,'.player-submit')
  await p.locator('.player-button.personal').waitFor()
  const second=await p.context().newPage()
  second.on('pageerror',err=>errors.push(err.message))
  await second.goto(url)
  await second.locator('.player-button.personal').waitFor()
  await enter(second,'chess')
  await enter(p,'chess')
  assert.equal(await p.locator('.tutorial-row.finished').count(),0)
  let refuse=true
  await p.route('**/api/player',route=>{
    const req=route.request()
    if(refuse&&req.method()==='POST'&&req.postDataJSON().op==='save'){
      refuse=false
      return route.fulfill({status:503,json:{error:'server'}})
    }
    return route.continue()
  })
  await step(p,'first')
  await solve(p,courses.chess[0])
  assert.match(await p.locator('.tutorial-sync').textContent(),/再試行/)
  await p.locator('.player-button i[data-status=saved]').waitFor({state:'attached'})
  await p.locator('.tutorial-sync').waitFor({state:'hidden'})
  await step(second,'goal')
  await solve(second,courses.chess[1])
  assert.match(await second.locator('.tutorial-sync').textContent(),/重なり.*進み具合/)
  assert.ok(await second.locator('.tutorial-result').isVisible())
  await button(second,'目次').click()
  assert.equal(await second.locator('.tutorial-row.finished').count(),1)
  await button(second,'閉じる').click()
  await enter(second,'go')
  await step(second,'first')
  await solve(second,courses.go[0])
  await second.locator('.player-button i[data-status=conflict]').waitFor({state:'attached'})
  const general=await second.locator('.tutorial-sync').textContent()
  assert.doesNotMatch(general,/進み具合|進捗/)
  assert.match(general,/記録/)
  await second.close()
  await p.reload()
  await p.locator('.player-button.personal').waitFor()
  await enter(p,'chess')
  assert.equal(await p.locator('[data-lesson=first].finished').count(),1)
  assert.deepEqual(await progress(p,'chess'),[])
  await button(p,'閉じる').click()
  await enter(p,'go')
  assert.equal(await p.locator('[data-lesson=first].finished').count(),1)
  await p.context().close()
  console.log('account save, retry, conflict, guest isolation OK')
}

async function shell(){
  const p=await device(false,true)
  await p.goto(url)
  await p.locator('.tutorial-open').waitFor()
  await p.evaluate(()=>navigator.serviceWorker.ready)
  await p.context().setOffline(true)
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.tutorial-open').waitFor()
  for(const kind of games){
    await enter(p,kind)
    await click(p,'.tutorial-start')
    await solve(p,courses[kind][0])
    await button(p,'閉じる').click()
  }
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.lobby').waitFor()
  for(const kind of games)assert.deepEqual(await progress(p,kind),[])
  await p.context().close()
  console.log('installed shell offline, all 5 games OK')
}

try{
  if(has('accounts'))await accounts()
  else if(has('shell'))await shell()
  else if(has('layout'))await layout()
  else if(has('progress')){await practice();await denied()}
  else await complete()
  assert.deepEqual(errors,[])
  console.log(wk?'WebKit':'Chromium','OK')
}finally{await browser.close()}
