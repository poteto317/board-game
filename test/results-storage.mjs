import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {history} from './drill-fixtures.mjs'
import {profileHeader} from '../lib/player/identity.ts'
import {browser,url,errors,has,tap,remote} from './mahjong-browser-tools.mjs'

// Only send a simulated platform identity to the local development server.
assert.ok(!remote&&new URL(url).hostname==='127.0.0.1')
const db='banbiyori-results'
const old=['seat-000123','banbiyori-local-v1','banbiyori-seat-v1','banbiyori-result-v1-broken',
  'banbiyori-mj-v1-result-old','banbiyori-mj-v1-cpu','banbiyori-drill-v1-question',
  'banbiyori-drill-daily-v1-last','banbiyori-tutorial-v1-shogi','banbiyori-mj-v1-study']
const keep=['banbiyori-hints','banbiyori-audio','banbiyori-settings-v1-go','unrelated']
async function setup(member=false){
  const ctx=await browser.newContext({serviceWorkers:'block',locale:'ja-JP',
    extraHTTPHeaders:member?{'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'}:{}})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
  const other=await ctx.newPage()
  await other.route(url+'old.html',r=>r.fulfill({contentType:'text/html',body:'old version'}))
  await other.goto(url+'old.html')
  await other.evaluate(async({db,old,keep})=>{
    window.create=(name)=>new Promise((resolve,reject)=>{
      const open=indexedDB.open(name,1)
      open.onupgradeneeded=()=>open.result.createObjectStore('results').put('legacy','id')
      open.onsuccess=()=>resolve(open.result)
      open.onerror=()=>reject(open.error)
    })
    for(const k of old)localStorage.setItem(k,'{malformed')
    for(const k of keep)localStorage.setItem(k,'off')
    window.legacy=await create(db)
    const control=await create('control')
    control.close()
  },{db,old,keep})
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(15000)
  if(has('shell'))await p.route(url,r=>r.fulfill({path:'public/offline.html',contentType:'text/html;charset=utf-8'}))
  return {ctx,other,p}
}
async function open(p){
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.locator('.lobby').waitFor()
}
async function gone(p){
  await p.waitForFunction(async name=>!(await indexedDB.databases()).some(d=>d.name===name),db)
  await p.waitForFunction(keys=>keys.every(k=>localStorage.getItem(k)===null),old)
  assert.deepEqual(await p.evaluate(keys=>keys.map(k=>localStorage.getItem(k)),keep),keep.map(()=>'off'))
  const value=await p.evaluate(async()=>{
    const control=await create('control')
    const item=control.transaction('results').objectStore('results').get('id')
    return new Promise(resolve=>{item.onsuccess=()=>{control.close();resolve(item.result)}})
  })
  assert.equal(value,'legacy')
}
async function blocked(){
  const {p,ctx,other}=await setup()
  const requests=[]
  p.on('request',r=>{if(r.url().includes('/api/player'))requests.push(r.method())})
  await open(p)
  await p.locator('.guest-cleanup').getByText(/待っています/).waitFor()
  await tap(p,'リバーシ')
  await p.locator('dialog .cpu-entry').click()
  await tap(p,'対戦を始める')
  await p.locator('.cell.enabled').first().click()
  await other.evaluate(()=>legacy.close())
  await p.locator('.guest-cleanup').waitFor({state:'detached'})
  await gone(other)
  await tap(p,'投了')
  await tap(p,'投了する')
  await p.locator('.instant-replay').waitFor()
  await tap(p,'ボードゲーム ホーム')
  await other.evaluate(async({db,old})=>{
    const conn=await create(db)
    for(const k of old)localStorage.setItem(k,'old tab')
    conn.close()
    localStorage.removeItem('banbiyori-result-v1-broken')
  },{db,old})
  await gone(other)
  assert.deepEqual(requests,[])
  await ctx.close()
  console.log('blocked IDB unblocks without losing the current board, late writes removed')
}
async function locked(key){
  const {ctx,other,p}=await setup()
  await other.evaluate(()=>legacy.close())
  await p.addInitScript(key=>{
    const original=window[key]
    window.restore=()=>Object.defineProperty(window,key,{configurable:true,value:original})
    Object.defineProperty(window,key,{configurable:true,get(){throw new DOMException('Storage disabled','SecurityError')}})
  },key)
  await open(p)
  await p.locator('.guest-cleanup').getByText(/削除できません/).waitFor()
  if(key==='localStorage'){
    await other.waitForFunction(async name=>!(await indexedDB.databases()).some(d=>d.name===name),db)
  }else await other.waitForFunction(keys=>keys.every(k=>localStorage.getItem(k)===null),old)
  await p.evaluate(()=>restore())
  await p.locator('.guest-cleanup button').click()
  await p.locator('.guest-cleanup').waitFor({state:'detached'})
  await gone(other)
  await ctx.close()
  console.log(key,'storage failure shown, retry succeeded')
}
async function member(){
  const {ctx,other,p}=await setup(true)
  const {tag}=await (await ctx.request.get(url+'api/player')).json()
  const send=async data=>{
    const r=await ctx.request.post(url+'api/player',{headers:{[profileHeader]:tag,Origin:new URL(url).origin},data})
    assert.equal(r.status(),200)
    return r.json()
  }
  await send({op:'start',name:'こはく'})
  const match=history('reversi')
  const row={key:'banbiyori-result-v1-'+match.id,revision:0,value:JSON.stringify(match)}
  assert.deepEqual((await send({op:'save',entries:[row]})).saved,[true])
  await other.evaluate(k=>{
    legacy.close()
    localStorage.setItem('banbiyori-player-mode','on')
    localStorage.setItem(k,'different guest')
  },row.key)
  await open(p)
  await p.locator('.player-button.personal').waitFor()
  await gone(other)
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),row.key),null)
  assert.equal(await p.evaluate(()=>localStorage.getItem('banbiyori-player-mode')),'on')
  await tap(p,'対戦成績')
  await p.getByText('1局',{exact:true}).first().waitFor()
  const {entries}=await send({op:'load',after:''})
  assert.equal(entries.find(e=>e.key===row.key)?.value,row.value)
  await ctx.close()
  console.log('member startup cleaned the old device copy, preserved the account row with the same key')
}
try{
  await blocked()
  await locked('localStorage')
  await locked('indexedDB')
  await member()
  assert.deepEqual(errors,[])
}finally{await browser.close()}
