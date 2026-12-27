import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {chromium} from 'playwright-core'

const base=process.argv.find(a=>/^https?:/.test(a))||'http://127.0.0.1:8820/'
const members=process.argv.includes('members')
const away=!members&&base==='http://127.0.0.1:8820/'
if(members)assert.equal(base,'http://127.0.0.1:8820/')
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const tags=new Map()
async function send(p,cmd){
  const r=await p.request.post(base+'api/player',{headers:{Origin:new URL(base).origin,'X-Banbiyori-Player':tags.get(p)},data:cmd})
  assert.equal(r.status(),200)
  return r.json()
}
async function seat(width){
  const ctx=await browser.newContext({viewport:{width,height:840},locale:'ja-JP',hasTouch:true,isMobile:true,
    extraHTTPHeaders:members?{'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'}:{}})
  const p=await ctx.newPage()
  p.setDefaultTimeout(base.startsWith('https:')?26000:14000)
  p.on('pageerror',e=>errors.push(e.message))
  if(members){
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
    const {tag}=await (await p.request.get(base+'api/player')).json()
    tags.set(p,tag)
    await send(p,{op:'start',name:'対局者'+width})
    await ctx.addInitScript(()=>localStorage.setItem('banbiyori-player-mode','on'))
  }else p.on('request',r=>{if(new URL(r.url()).pathname==='/api/player')errors.push('guest account request')})
  return p
}
const [host,guest]=await Promise.all([seat(390),seat(425)])
const both=fn=>Promise.all([host,guest].map(fn))
const click=(page,selector)=>page.locator(selector).first().click()
async function privateGuest(p){
  const keys=await p.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)])
  assert.deepEqual(keys.filter(k=>/^(?:seat-|banbiyori-(?:seat|local|cpu|practice|result|drill)-)/.test(k)),[])
  assert.equal(await p.evaluate(async()=> (await indexedDB.databases()).some(d=>d.name==='banbiyori-results')),false)
  assert.equal(await p.locator('.result-link,.past-game,.resumes button').count(),0)
}
async function guestHome(p,unfinished=false){
  await click(p,'.brand')
  if(unfinished)await click(p,'dialog .primary')
  await p.locator('.lobby').waitFor()
}
async function guestRound(invite){
  // Opening the room link in another tab never reuses a guest's seat.
  const tab=await host.context().newPage()
  await tab.goto(invite,{waitUntil:'domcontentloaded'})
  await tab.locator('dialog .join-form').waitFor()
  assert.equal(await tab.locator('.match,.resumes button').count(),0)
  await tab.close()
  await guestHome(guest,true)
  await click(guest,'.resumes button')
  await guest.getByText('1手',{exact:true}).first().waitFor()
  await both(privateGuest)
}
const score=async(p,wins,losses,rate)=>{
  await click(p,'.result-link')
  await p.getByText((wins+losses)+'局',{exact:true}).first().waitFor()
  assert.equal(await p.locator('.result-game.gomoku').getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('.result-modes [data-mode=online]').getAttribute('aria-pressed'),'true')
  assert.deepEqual(await p.locator('.counters b').allTextContents(),[String(wins),String(losses),'0'])
  assert.equal(await p.locator('.win-ring b').innerText(),rate)
  assert.equal(await p.locator('.past-game').count(),wins+losses)
  assert.equal(await p.locator('.result-warning').count(),0)
  await click(p,'.result-book .icon')
}
async function resign(p){
  await click(p,'.match-actions .row .sub:first-child')
  await click(p,'dialog .danger')
  await both(page=>page.locator(members?'.result-link':'.instant-replay').waitFor())
}
async function database(p){
  const {entries}=await send(p,{op:'load',after:''})
  return entries.filter(e=>e.key.startsWith('banbiyori-result-v1-')).map(e=>JSON.parse(e.value)).sort((a,b)=>a.at-b.at)
}
async function check(n){
  const [a,b]=await both(database)
  assert.equal(a.length,n);assert.equal(b.length,n)
  assert.equal(new Set(a.map(r=>r.id)).size,n)
  const withoutOpponent=r=>({...r,opponent:null})
  assert.deepEqual(a.map(withoutOpponent),b.map(r=>withoutOpponent({...r,side:1-r.side})))
  for(const r of a)assert.equal(r.opponent.tag,tags.get(guest))
  for(const r of b)assert.equal(r.opponent.tag,tags.get(host))
  if(n)assert.deepEqual(a[0].line,{version:1,steps:[{to:112}]})
  if(n===2)assert.deepEqual(a[1].line,{version:1,steps:[]})
  for(const r of a)assert.deepEqual(Object.keys(r).sort(),['at','id','kind','line','mode','opponent','ply','reason','side','winner'])
}
async function finishWhileAway(op,invite){
  const code=new URL(invite).searchParams.get('room')
  await guestHome(guest,true)
  await click(host,'.match-actions .row .sub:first-child')
  await click(host,'dialog .danger')
  await host.locator('.instant-replay').waitFor()
  if(op==='join'){
    await guest.locator('.join-form input').fill(code)
    await click(guest,'.join-form button')
  }else await click(guest,'.resumes button')
  await guest.locator('.instant-replay,.lobby .notice').first().waitFor()
  assert.equal(await guest.locator('.match,.review-button,.instant-replay').count(),0)
  assert.match(await guest.locator('.lobby .notice').innerText(),/終了/)
  assert.equal(new URL(guest.url()).searchParams.has('room'),false)
  await privateGuest(guest)
  await guestHome(host)
  await privateGuest(host)
  console.log('guest cannot retrieve finished game via',op)
}
async function guestFinish(){
  await both(privateGuest)
  await click(guest,'.review-button[data-ready]')
  await click(guest,'.review-compare button')
  const before=guest.getByRole('button',{name:'着手前',exact:true})
  assert.equal(await before.getAttribute('aria-pressed'),'true')
  const workers=await guest.evaluate(()=>window.reviewWorkers)
  assert.ok(workers>0)
  await click(host,'.match-actions .primary')
  await guest.getByText('相手が再戦を希望しています。',{exact:true}).waitFor({state:'attached'})
  await guest.locator('.review-card.actual').waitFor()
  assert.equal(await before.getAttribute('aria-pressed'),'true','a vote must not reset comparison')
  assert.equal(await guest.evaluate(()=>window.reviewWorkers),workers,'analysis must not restart')
  await click(guest,'.replay-dialog>.modal-panel>.modal-head .icon')
  await click(guest,'.match-actions .primary')
  await both(p=>p.getByText('0手',{exact:true}).first().waitFor())
  await guest.getByText('あなたの番',{exact:true}).waitFor()
  await guestHome(guest,true)
  await click(guest,'.resumes button')
  await guest.getByText('あなたの番',{exact:true}).waitFor()
  await resign(guest)
  await both(async p=>{
    assert.equal(await p.locator('.review-button').count(),0)
    await guestHome(p)
    await privateGuest(p)
    await p.reload({waitUntil:'domcontentloaded'})
    await p.locator('.lobby').waitFor()
    await privateGuest(p)
  })
  console.log('guest review, anonymous rematch, in-page return and ended rooms leave no record')
}
async function membersFinish(invite){
  const first=p=>p===host?score(p,0,1,'0%'):score(p,1,0,'100%')
  await both(first)
  await both(p=>p.reload({waitUntil:'domcontentloaded'}))
  await both(first);await check(1)
  const tab=await host.context().newPage()
  tab.on('pageerror',e=>errors.push(e.message))
  await tab.goto(invite,{waitUntil:'domcontentloaded'})
  await score(tab,0,1,'0%');await tab.close()
  await check(1)
  console.log('online win and loss, repeat visits, reload, concurrent tab, privacy PASS')
  await click(host,'.match-actions .primary')
  await guest.getByText('相手が再戦を希望しています。',{exact:true}).waitFor()
  await both(first);await check(1)
  await click(guest,'.match-actions .primary')
  await both(p=>p.getByText('0手',{exact:true}).first().waitFor())
  await guest.getByText('あなたの番',{exact:true}).waitFor()
  await resign(guest)
  await both(async p=>assert.equal(await p.locator('.review-button').count(),0))
  await both(p=>score(p,1,1,'50%'))
  await both(p=>p.reload({waitUntil:'domcontentloaded'}))
  await both(p=>score(p,1,1,'50%'))
  await check(2)
  await both(async p=>{
    await click(p,'.result-link')
    assert.equal(await p.locator('.inspect-record').count(),1)
    await p.locator('.past-game').last().locator('.inspect-record').click()
    await p.locator('.review-card.actual').waitFor()
    await click(p,'.review-switch')
    assert.equal(await p.locator('.replay-dialog .cell.last').getAttribute('data-idx'),'112')
    await click(p,'.position-cpu')
    await click(p,'.practice-dialog .level.easy')
    await click(p,'.practice-dialog .start-cpu')
    await p.locator('.match.gomoku.solo').waitFor()
    assert.equal(new URL(p.url()).searchParams.has('room'),false)
    const {entries}=await send(p,{op:'load',after:''})
    const fork=JSON.parse(entries.find(e=>e.key==='banbiyori-practice-v1-gomoku').value)
    assert.equal(fork.line.start.turn,1)
    assert.equal(fork.line.start.cells[112],'b')
    assert.equal(fork.cpu.human,1)
    assert.equal(fork.line.start.ply,1)
    assert.equal(fork.offsets.length,0)
    await click(p,'.cell.enabled[data-idx="111"]')
    await p.getByText('3手',{exact:true}).waitFor()
    await click(p,'.match-actions .row .sub:last-child')
    await click(p,'dialog .primary')
    await p.getByRole('button',{name:/五目並べ・部屋 .* に戻る/}).click()
    await p.locator('.result-link').waitFor()
    await p.getByText('0手',{exact:true}).waitFor()
  })
  await check(2)
  console.log('replay older online round and fork on both devices, original room unchanged PASS')
}
try{
  await host.goto(base,{waitUntil:'domcontentloaded'})
  await host.waitForFunction(()=>!!window.banbiyoriBack)
  async function openRoom(){
    await click(host,'.game-card.gomoku');await click(host,'.mode.online')
    await host.locator('.invitation .qr').waitFor()
    const invite=host.url()
    await guest.goto(invite,{waitUntil:'domcontentloaded'})
    await click(guest,'dialog .join-form button')
    await both(p=>p.locator('.board-frame.gomoku').waitFor())
    await both(async p=>assert.equal(await p.locator('.hint-button,.hint-card').count(),0))
    await click(host,'.cell[data-idx="112"]')
    await both(p=>p.getByText('1手',{exact:true}).first().waitFor())
    return invite
  }
  if(away){
    for(const op of ['read','join'])await finishWhileAway(op,await openRoom())
  }
  const invite=await openRoom()
  if(members)await check(0)
  else await guestRound(invite)
  if(!members)await guest.evaluate(()=>{
    window.reviewWorkers=0
    const Native=window.Worker
    window.Worker=class extends Native{
      constructor(path,options){
        super(path,options)
        if(options?.name==='banbiyori-review')window.reviewWorkers++
      }
    }
  })
  await resign(host)
  await both(async p=>{
    await click(p,'.review-button[data-ready]')
    await p.locator('.review-card.actual').waitFor()
    assert.equal(await p.locator('.review-seat select').inputValue(),p===host?'0':'all')
    assert.equal(await p.locator('.review-board .cell.last').getAttribute('data-idx'),'112')
    assert.equal(await p.locator('.review-clear').count(),1)
    await click(p,'.replay-dialog>.modal-panel>.modal-head .icon')
  })
  console.log('both clients can inspect the same move including a guest without a move PASS')
  if(members)await membersFinish(invite)
  else await guestFinish()
  assert.deepEqual(errors,[])
  console.log(members?'account room, online result and replay PASS':'guest online results PASS')
}catch(e){
  console.log(errors)
  for(const p of [host,guest])console.log((await p.locator('body').innerText({timeout:1200}).catch(()=>'-')).replace(/\d{6}/g,'------').slice(-290))
  throw e
}finally{await browser.close()}
