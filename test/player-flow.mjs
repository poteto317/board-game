import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {chromium,webkit} from 'playwright-core'
import {tagText,profileHeader} from '../lib/player/identity.ts'
import {records,own} from './drill-fixtures.mjs'
import {games} from '../lib/game.ts'

const wk=process.argv.includes('webkit'),shots=process.argv.includes('shots')
// Local Wrangler only. Simulate two already verified platform identities
// at the trusted server boundary. This test never contacts a hosted site.
const url='http://127.0.0.1:8820/'
const origin=new URL(url).origin
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const errors=[],pages=[]
const fixture=()=>({'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'})
const one=fixture(),two=fixture()
const name='こはく'
async function device(headers={},width=390){
  const ctx=await browser.newContext({locale:'ja-JP',timezoneId:'Asia/Tokyo',viewport:{width,height:844},hasTouch:true,isMobile:true,
    deviceScaleFactor:1,extraHTTPHeaders:headers,serviceWorkers:process.argv.includes('shell')?'allow':'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const p=await ctx.newPage()
  p.setDefaultTimeout(19000)
  p.setDefaultNavigationTimeout(60000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url+'api/'))console.log(r.status(),new URL(r.url()).pathname)})
  pages.push(p)
  return p
}
const on=(p,loc)=>p.locator(loc).first().waitFor()
const click=(p,loc)=>p.locator(loc).first().click()
const shot=async(p,name)=>{if(shots){await p.waitForTimeout(240);await p.screenshot({path:'work/p-'+name+'.png'})}}
const nav=async(p,dest)=>{await p.goto(dest,{waitUntil:'domcontentloaded'})}
const member=p=>on(p,'.player-button.personal')
const saved=p=>p.locator('.player-button i[data-status="saved"]').waitFor({state:'attached'})
const id=p=>p.request.get(url+'api/player').then(r=>r.json())
const send=async(p,tag,data)=>{
  const res=await p.request.post(url+'api/player',{headers:{[profileHeader]:tag,Origin:origin},data})
  assert.equal(res.status(),200)
  return res.json()
}
async function register(p,label=name){
  await nav(p,url+'?account=1')
  await p.locator('.player-name input').fill(label)
  await click(p,'.player-submit')
  await member(p)
  const {profile}=await id(p)
  assert.equal(profile.name,label)
  return profile
}
async function entries(p){
  const {tag}=await id(p)
  const out=new Map()
  let after=''
  while(after!==null){
    const data=await send(p,tag,{op:'load',after})
    for(const row of data.entries)out.set(row.key,row.value)
    after=data.next
  }
  return out
}
const checkStorage=async p=>{
  const keys=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k!=='banbiyori-player-mode'))
  assert.deepEqual(keys,[])
  if(!wk)assert.equal(await p.evaluate(async()=> (await indexedDB.databases()).some(d=>d.name==='banbiyori-results')),false)
}
async function home(p,leave=false){
  await click(p,'.match-actions .row .sub:last-child')
  if(leave)await click(p,'dialog .primary')
  await member(p)
  await saved(p)
}
const resign=async(p,guest=false)=>{
  await click(p,'.match-actions .row .sub:nth-last-child(2)')
  await click(p,'dialog .danger')
  await on(p,guest?'.instant-replay':'.result-link')
}
const cell=(p,i)=>click(p,'.cell.enabled[data-idx="'+i+'"]')
async function input(p,a){
  if(a.control==='pass')return click(p,'.drill-pass')
  if(a.drop)await click(p,'.answering .mine [data-drop="'+a.drop+'"]')
  if(a.from!==undefined)await cell(p,a.from)
  await cell(p,a.to)
  if(await p.locator('.answering .confirm-point button:enabled').count())await click(p,'.answering .confirm-point button:enabled')
  if(await p.locator('.shogi-choice').count())await click(p,'.shogi-choice .'+(a.promotion?'primary':'sub'))
}
const goalKey=kind=>'banbiyori-drill-daily-v1-'+kind
async function drills(){
  const p=await device(one),b=await device(two)
  const card=await register(p),other=await register(b)
  assert.notEqual(card.tag,other.tag)
  const rows=records.map(r=>({key:'banbiyori-result-v1-'+r.id,value:JSON.stringify(r),revision:0}))
  assert.ok((await send(p,card.tag,{op:'save',entries:rows})).saved.every(Boolean))
  assert.equal((await entries(b)).size,0)
  await p.reload({waitUntil:'domcontentloaded'})
  await member(p)
  await click(p,'.daily-open')
  await on(p,'.daily-plan')
  for(const r of records){
    const kind=r.kind
    await click(p,'.weakness-dialog .result-game.'+kind)
    await on(p,'.training.'+kind+' .daily-task[data-source=personal]')
    await click(p,'.daily-goals [data-goal="1"]')
    await saved(p)
    const journal=JSON.parse((await entries(p)).get(goalKey(kind)))
    const q=own(r).find(q=>q.key===journal.days[0].slots[0].id)
    assert.ok(q)
    await click(p,'.daily-start')
    await on(p,'.drill-puzzle.'+kind)
    await input(p,q.item.better)
    await on(p,'.drill-verdict.right')
    await click(p,'.drill-next')
    await click(p,'.drill-finish')
    await on(p,'.daily-goal.achieved')
    await saved(p)
    const mine=await entries(p)
    assert.equal(mine.get('banbiyori-drill-v1-'+q.key),'solved')
    assert.equal(JSON.parse(mine.get('banbiyori-drill-stats-v1-'+q.key)).solo,1)
    assert.equal(JSON.parse(mine.get(goalKey(kind))).days[0].slots[0].solved,true)
    console.log(kind,'own result, first try, goal saved')
  }
  assert.equal((await entries(b)).size,0)
  await checkStorage(p)
  const next=await device(one)
  await nav(next,url+'?account=1')
  await click(next,'.daily-open')
  await on(next,'.daily-goal.achieved')
  assert.equal(await next.locator('.daily-badge.complete').count(),games.length)
  await click(next,'.weakness-dialog .trend-open')
  await on(next,'.rate-card.practice .rate-value')
  await shot(next,'authenticated-progress')
  await click(next,'.weakness-dialog .modal-head .icon')
  await click(next,'.results-open')
  await click(next,'.result-modes [data-mode=cpu]')
  await click(next,'.result-game.all')
  assert.equal(await next.locator('.past-game').count(),5)
  await click(next,'.past-game .play-record')
  await on(next,'.replay-dialog')
  await click(b,'.results-open')
  assert.equal(await b.locator('.past-game').count(),0)
  await checkStorage(next)
  console.log('Five games, identical nicknames, private stats, replay, analytics and goals on another device PASS')
}
async function match(){
  const host=await device(one),guest=await device(two,320)
  const h=await register(host),g=await register(guest)
  const both=fn=>Promise.all([host,guest].map(fn))
  await click(host,'.game-card.gomoku')
  await click(host,'.mode.online')
  await on(host,'.invitation .qr')
  const invite=host.url()
  await nav(guest,invite)
  await click(guest,'dialog .join-form button')
  await both(p=>on(p,'.match-opponent'))
  assert.match(await host.locator('.match-opponent').innerText(),new RegExp(tagText(g.tag)))
  assert.match(await guest.locator('.match-opponent').innerText(),new RegExp(tagText(h.tag)))
  await shot(guest,'room-320')
  await cell(host,112)
  await both(p=>p.getByText('1手',{exact:true}).first().waitFor())
  await home(guest,true)
  const next=await device(two)
  await nav(next,url+'?account=1')
  await click(next,'.resumes .link')
  await on(next,'.match-opponent')
  assert.match(await next.locator('.match-opponent').innerText(),new RegExp(tagText(h.tag)))
  await cell(next,111)
  await host.getByText('2手',{exact:true}).first().waitFor()
  await resign(host)
  await on(next,'.result-link')
  for(const p of [host,next]){
    await click(p,'.result-link')
    await on(p,'.past-opponent')
    assert.deepEqual(await p.locator('.counters b').allTextContents(),p===host?['0','1','0']:['1','0','0'])
    assert.match(await p.locator('.past-opponent').innerText(),new RegExp(tagText(p===host?g.tag:h.tag)))
    await shot(p,p===host?'loser':'winner')
    await click(p,'.result-book .modal-head .icon')
    await home(p)
    await checkStorage(p)
    const mine=await entries(p)
    assert.equal([...mine].filter(([key])=>key.startsWith('banbiyori-result-v1-')).length,1)
    assert.ok(!JSON.stringify([...mine]).includes('token'))
    assert.ok(!JSON.stringify([...mine]).includes('userId'))
  }
  console.log('Resumed own signed seat elsewhere, played, stored opposite results, public name and tag only PASS')
  await guest.close()
  const anon=await device()
  await click(host,'.game-card.chess')
  await click(host,'.mode.online')
  await on(host,'.room-code')
  await nav(anon,host.url())
  await click(anon,'dialog .join-form button')
  await on(anon,'.match-opponent')
  await on(host,'.match-opponent')
  assert.match(await anon.locator('.match-opponent').innerText(),new RegExp(tagText(h.tag)))
  assert.equal(await host.locator('.match-opponent b').innerText(),'ゲスト')
  await resign(anon,true)
  assert.equal(await anon.locator('.result-link').count(),0)
  await checkStorage(anon)
  await on(host,'.result-link')
  await home(host)
  await anon.close()
  console.log('Guest invitation and play with signed host PASS')
  await click(host,'.solo-shortcut')
  await click(host,'.solo-game.shogi')
  await click(host,'.level.normal')
  await click(host,'.side-picker button:first-child')
  await click(host,'.start-cpu')
  await cell(host,56)
  await cell(host,47)
  await host.getByText('2手',{exact:true}).waitFor()
  await home(host,true)
  await checkStorage(host)
  const fresh=await device(one)
  await nav(fresh,url+'?account=1')
  await click(fresh,'.solo-continue')
  await fresh.getByText('2手',{exact:true}).waitFor()
  await click(fresh,'.match-actions .row .sub:first-child')
  await fresh.getByText('0手',{exact:true}).waitFor()
  await cell(fresh,56);await cell(fresh,47)
  await fresh.getByText('2手',{exact:true}).waitFor()
  await resign(fresh)
  await home(fresh)
  assert.equal(await next.locator('.solo-continue').count(),0)
  await host.reload({waitUntil:'domcontentloaded'})
  await member(host)
  assert.equal(await host.locator('.solo-continue').count(),0)
  await click(host,'.results-open')
  await click(host,'[data-mode=cpu]')
  await click(host,'.result-game.shogi')
  await on(host,'.past-game')
  assert.deepEqual(await host.locator('.counters b').allTextContents(),['0','1','0'])
  await checkStorage(host)
  console.log('Actual CPU game, signed resume from a new device, undo, surrender, another account has no save PASS')
  // Change the platform identity when the old screen is in the background.
  await host.context().setExtraHTTPHeaders(two)
  await host.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await on(host,'.player-guest')
  assert.equal(await host.locator('.result-book').count(),0)
  assert.ok(!(await host.locator('body').innerText()).includes(h.tag))
  console.log('Different authenticated viewer on foreground returns to locked page PASS')
}
async function layout(){
  const widths=[[320,568],[360,710],[367,670],[390,844],[391,812],[430,932],[512,722],[730,820],[731,816],[830,470],[861,750],[980,721],[1024,830],[1366,850]]
  const p=await device(one)
  const long='すもももももももものうち'
  const faults=[]
  async function measure(view){
    for(const [width,height] of widths){
      await p.setViewportSize({width,height})
      // A phone-sized viewport may still be finishing a landscape
      // layout. Inspect the rendered board after the resize has painted.
      await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      await p.waitForTimeout(130)
      const bad=await p.evaluate(()=>{
        const issues=[]
        const root=document.querySelector('dialog[open]')??document.documentElement
        if(root.scrollWidth>root.clientWidth+1)issues.push('page width '+root.scrollWidth+'/'+root.clientWidth)
        const board=root.querySelector('.game-layout .board-frame')?.getBoundingClientRect()
        if(board&&(board.width<200||board.left<-1||board.right>innerWidth+1)){
          issues.push('board bounds '+board.left+' to '+board.right)
        }
        for(const el of root.querySelectorAll('.top-inner,.player-button,.player-card,.player-sync,.player-body,.past-opponent,.match-opponent,.player-dialog input,button.player-submit,.player-screen,nav,.player-benefit,.player-name')){
          if(el.getBoundingClientRect().right>innerWidth+1)issues.push('right '+el.className)
          if(el.offsetWidth&&el.scrollWidth>el.clientWidth+2)issues.push('overflow '+el.className+' '+el.scrollWidth+'/'+el.clientWidth)
        }
        return issues
      })
      if(bad.length)faults.push([view,width,bad])
      if(width===320||width===390||width===1366)await shot(p,view+'-'+width)
    }
  }
  await nav(p,url)
  await on(p,'.player-button')
  await measure('guest')
  await click(p,'.player-button')
  await measure('login')
  await nav(p,url+'?account=1')
  await p.locator('.player-name input').fill(long)
  await measure('setup')
  await click(p,'.player-submit')
  await member(p)
  await measure('signed')
  await click(p,'.player-button')
  await measure('profile')
  await click(p,'.player-card .icon')
  await measure('edit')
  await click(p,'.player-dialog .modal-head .icon')
  await click(p,'.game-card.go')
  await click(p,'.mode.online')
  await on(p,'.room-code')
  const q=await device(two)
  await register(q,long)
  await nav(q,p.url())
  await click(q,'dialog .join-form button')
  await on(p,'.match-opponent')
  await measure('opponent')
  await resign(p)
  await click(p,'.result-link')
  await on(p,'.past-opponent')
  await measure('history')
  assert.deepEqual(faults,[])
  console.log('Responsive alias, sign-in, play and history 320 to 1366 PASS')
}
async function shell(){
  const p=await device()
  await nav(p,url)
  await on(p,'.player-button:not(.personal)')
  await p.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:45000})
  await click(p,'.daily-open')
  await on(p,'.daily-goals')
  await click(p,'.daily-goals [data-goal="5"]')
  await click(p,'.weakness-dialog .modal-head .icon')
  const guestGoal=()=>p.evaluate(key=>localStorage.getItem(key),goalKey('reversi'))
  const local=await guestGoal()
  assert.equal(local,null)
  await p.context().setExtraHTTPHeaders(one)
  await register(p,'夏みかん')
  assert.ok(await p.locator('#root[data-bundle]').count())
  await click(p,'.daily-open')
  await on(p,'.daily-goals')
  await click(p,'.daily-goals [data-goal="1"]')
  await click(p,'.weakness-dialog .modal-head .icon')
  await saved(p)
  await p.reload({waitUntil:'domcontentloaded'})
  await member(p)
  await p.locator('.daily-short-detail').filter({hasText:'1問'}).waitFor()
  assert.equal(await guestGoal(),local)
  const cached=await p.evaluate(async()=>{
    const paths=[]
    for(const key of await caches.keys()){
      for(const req of await (await caches.open(key)).keys())paths.push(new URL(req.url).pathname)
    }
    return paths
  })
  assert.ok(cached.includes('/offline.html'))
  assert.ok(!cached.some(path=>path.startsWith('/api/')||path.includes('chatgpt')))
  await p.context().setExtraHTTPHeaders({})
  await p.reload({waitUntil:'domcontentloaded'})
  await on(p,'.player-guest')
  assert.equal(await p.locator('.player-button.personal').count(),0)
  await click(p,'.player-guest')
  await on(p,'.player-button:not(.personal)')
  await p.locator('.daily-short-detail').filter({hasText:'3問'}).waitFor()
  assert.equal(await guestGoal(),local)
  console.log('Cached shell uses live identity, forgets guest goal, excludes private requests and handles expiry PASS')
}

async function locks(){
  const unknown=await device()
  await nav(unknown,url+'?account=1&room=456321')
  await on(unknown,'a.player-login')
  const back=await unknown.locator('a.player-login').getAttribute('href')
  assert.equal(new URL(back,url).searchParams.get('return_to'),'/?account=1&room=456321')
  await click(unknown,'.player-guest')
  await on(unknown,'dialog .join-form')
  assert.equal(await unknown.locator('dialog .join-form input').inputValue(),'456321')
  await unknown.close()
  const p=await device(one)
  await register(p,'いちご')
  await click(p,'.daily-open')
  await on(p,'.daily-goals')
  await click(p,'.daily-goals [data-goal="5"]')
  await saved(p)
  const peer=await device(one)
  await nav(peer,url+'?account=1')
  await member(peer)
  await click(peer,'.daily-open')
  await on(peer,'.daily-goals')
  await click(peer,'.daily-goals [data-goal="1"]')
  await saved(peer)
  await click(p,'.daily-goals [data-goal="3"]')
  await p.locator('.player-button i[data-status="conflict"]').waitFor({state:'attached'})
  assert.equal(JSON.parse((await entries(p)).get(goalKey('reversi'))).goal,1)
  await click(p,'.weakness-dialog .modal-head .icon')
  // Wait for the new page. WebKit can return from the click while the
  // old page and its previously chosen goal are still on screen.
  await Promise.all([p.waitForEvent('domcontentloaded'),click(p,'.player-warning button')])
  await member(p)
  await p.locator('.daily-short-detail').filter({hasText:'1問'}).waitFor()
  assert.match(await p.locator('.daily-short-detail').innerText(),/1問/)
  await click(p,'.results-open')
  await on(p,'.result-book')
  const interrupted='**/api/player'
  await p.route(interrupted,r=>r.abort())
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await on(p,'.player-guard .primary')
  assert.equal(await p.locator('.result-book').isVisible(),false)
  await p.unroute(interrupted)
  await click(p,'.player-guard .primary')
  await on(p,'.result-book')
  await click(p,'.result-book .modal-head .icon')
  await p.route(interrupted,r=>r.abort())
  await click(p,'.daily-open')
  await click(p,'.daily-goals [data-goal="3"]')
  await click(p,'.weakness-dialog .modal-head .icon')
  await on(p,'.player-warning .retry')
  await p.unroute(interrupted)
  await click(p,'.player-warning .retry button')
  await saved(p)
  assert.equal(JSON.parse((await entries(p)).get(goalKey('reversi'))).goal,3)
  await checkStorage(p)
  await p.context().setExtraHTTPHeaders({})
  await click(p,'.daily-open')
  await click(p,'.daily-goals [data-goal="5"]')
  await on(p,'.player-guest')
  assert.equal(await p.locator('.daily-goals').count(),0)
  await checkStorage(p)
  // Verify with a full client reload on the other device. An expired
  // session on p must not have changed the account's last saved goal.
  await peer.bringToFront()
  await peer.reload({waitUntil:'domcontentloaded'})
  await member(peer)
  await peer.locator('.daily-short-detail').filter({hasText:'3問'}).waitFor()
  const stored=await peer.evaluate(async({key,header})=>{
    const {tag}=await (await fetch('/api/player')).json()
    const res=await fetch('/api/player',{method:'POST',headers:{'Content-Type':'application/json',[header]:tag},body:JSON.stringify({op:'load'})})
    return JSON.parse((await res.json()).entries.find(x=>x.key===key).value).goal
  },{key:goalKey('reversi'),header:profileHeader})
  assert.equal(stored,3)
  console.log('Login return path, stale device, foreground check failure, retry, session expiry and no guest write PASS')
}
try{
  if(process.argv.includes('shell'))await shell()
  else if(process.argv.includes('locks'))await locks()
  else if(process.argv.includes('drills'))await drills()
  else if(process.argv.includes('layout'))await layout()
  else await match()
  assert.deepEqual(errors,[])
  console.log('Player flow PASS',wk?'WebKit':'Chrome')
}catch(error){
  for(const p of pages)if(!p.isClosed()){
    console.log('UI',(await p.locator('body').innerText().catch(()=>'-')).slice(-310))
    await p.screenshot({path:'work/p-failed-'+pages.indexOf(p)+'.png'}).catch(()=>{})
  }
  console.log('Errors',errors.slice(-2))
  throw error
}finally{await browser.close()}
