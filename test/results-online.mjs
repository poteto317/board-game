import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
async function seat(width){
  const ctx=await browser.newContext({viewport:{width,height:840},locale:'ja-JP',hasTouch:true,isMobile:true})
  const p=await ctx.newPage()
  p.setDefaultTimeout(base.startsWith('https:')?26000:14000)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
const [host,guest]=await Promise.all([seat(390),seat(425)])
const both=fn=>Promise.all([host,guest].map(fn))
const click=(page,selector)=>page.locator(selector).first().click()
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
  await both(page=>page.locator('.result-link').waitFor())
}
async function database(p){
  return p.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('banbiyori-results')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      const all=db.transaction('matches','readonly').objectStore('matches').getAll()
      all.onerror=()=>reject(all.error)
      all.onsuccess=()=>{db.close();resolve(all.result.sort((a,b)=>a.at-b.at))}
    }
  }))
}
async function check(n){
  const [a,b]=await both(database)
  assert.equal(a.length,n);assert.equal(b.length,n)
  assert.equal(new Set(a.map(r=>r.id)).size,n)
  assert.deepEqual(a,b.map(r=>({...r,side:1-r.side})))
  if(n)assert.deepEqual(a[0].line,{version:1,steps:[{to:112}]})
  if(n===2)assert.deepEqual(a[1].line,{version:1,steps:[]})
  for(const r of a)assert.deepEqual(Object.keys(r).sort(),['at','id','kind','line','mode','ply','reason','side','winner'])
}
try{
  await host.goto(base,{waitUntil:'domcontentloaded'})
  await host.waitForFunction(()=>!!window.banbiyoriBack)
  await click(host,'.game-card.gomoku');await click(host,'.mode.online')
  await host.locator('.invitation .qr').waitFor()
  const invite=host.url()
  await guest.goto(invite,{waitUntil:'domcontentloaded'})
  await click(guest,'dialog .join-form button')
  await both(p=>p.locator('.board-frame.gomoku').waitFor())
  await both(async p=>assert.equal(await p.locator('.hint-button,.hint-card').count(),0))
  await click(host,'.cell[data-idx="112"]')
  await both(p=>p.getByText('1手',{exact:true}).first().waitFor())
  await check(0)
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
    const fork=await p.evaluate(()=>JSON.parse(localStorage.getItem('banbiyori-practice-v1-gomoku')))
    assert.equal(fork.pos.turn,1)
    assert.equal(fork.pos.cells[112],'b')
    assert.equal(fork.cpu.human,1)
    assert.equal(fork.line.start.ply,1)
    assert.equal(fork.history.length,0)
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
  assert.deepEqual(errors,[])
  console.log('online replay with reversed seats and new result, 1 win 1 loss 50% each PASS')
}catch(e){
  console.log(errors)
  for(const p of [host,guest])console.log((await p.locator('body').innerText({timeout:1200}).catch(()=>'-')).replace(/\d{6}/g,'------').slice(-290))
  throw e
}finally{await browser.close()}
