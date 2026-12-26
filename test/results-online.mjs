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
  for(const r of a)assert.deepEqual(Object.keys(r).sort(),['at','id','kind','mode','ply','reason','side','winner'])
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
  await click(host,'.cell[data-idx="112"]')
  await both(p=>p.getByText('1手',{exact:true}).first().waitFor())
  await check(0)
  await resign(host)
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
  await both(p=>score(p,1,1,'50%'))
  await both(p=>p.reload({waitUntil:'domcontentloaded'}))
  await both(p=>score(p,1,1,'50%'))
  await check(2)
  assert.deepEqual(errors,[])
  console.log('online replay with reversed seats and new result, 1 win 1 loss 50% each PASS')
}catch(e){
  console.log(errors)
  for(const p of [host,guest])console.log((await p.locator('body').innerText({timeout:1200}).catch(()=>'-')).replace(/\d{6}/g,'------').slice(-290))
  throw e
}finally{await browser.close()}
