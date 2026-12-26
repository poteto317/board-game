import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const browser=await chromium.launch({channel:'chrome'})
const errors=[]
const click=(p,s)=>p.locator(s).first().click()
const count=(p,n)=>p.getByText(n+'局',{exact:true}).first().waitFor()
async function tab(ctx){
  const p=await ctx.newPage()
  p.setDefaultTimeout(13000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  return p
}
async function lose(p,kind){
  await click(p,'.solo-shortcut');await click(p,'.solo-game.'+kind)
  await click(p,'.level.normal');await click(p,'.start-cpu')
  await click(p,'.match-actions .row .sub:nth-child(2)');await click(p,'dialog .danger')
  await p.locator('.result-link').waitFor()
}
async function reopen(p,n){
  await p.reload({waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  await click(p,'.results-open')
  await count(p,n)
}
async function storage(idb,local){
  const ctx=await browser.newContext()
  await ctx.addInitScript(({idb,local})=>{
    if(sessionStorage.enable)return
    const unavailable=()=>{throw new DOMException('Storage disabled','SecurityError')}
    if(!idb)Object.defineProperty(window,'indexedDB',{get:unavailable})
    if(!local)Object.defineProperty(window,'localStorage',{get:unavailable})
  },{idb,local})
  const p=await tab(ctx)
  await lose(p,'reversi')
  if(!idb&&!local)await p.locator('.result-warning').waitFor()
  await click(p,'.result-link');await count(p,1)
  await reopen(p,idb||local?1:0)
  assert.equal(await p.locator('.result-book .result-warning').count(),Number(!idb&&!local))
  if(!idb&&local){
    const id=await p.evaluate(()=>{
      const k=Object.keys(localStorage).find(k=>k.startsWith('banbiyori-result-v1-'))
      sessionStorage.enable='1'
      return k
    })
    assert.ok(id)
    await reopen(p,1)
    await p.waitForFunction(k=>!localStorage.getItem(k),id)
    await reopen(p,1)
    console.log('synchronous fallback imported into IndexedDB exactly once PASS')
  }
  await ctx.close()
  console.log('IndexedDB',idb,'localStorage',local,'storage or warning PASS')
}
try{
  await storage(false,true)
  await storage(true,false)
  await storage(false,false)
  const ctx=await browser.newContext()
  const [a,b,c]=await Promise.all([tab(ctx),tab(ctx),tab(ctx)])
  await click(c,'.results-open');await count(c,0)
  await Promise.all([lose(a,'chess'),lose(b,'shogi')])
  await count(c,2)
  assert.equal(await c.locator('.counters .loss b').innerText(),'2')
  await Promise.all([a,b,c].map(p=>reopen(p,2)))
  await c.evaluate(()=>{
    const broken='0'.repeat(32)
    localStorage.setItem('banbiyori-result-v1-'+broken,'{missing')
    localStorage.setItem('banbiyori-result-v1-'+'1'.repeat(32),JSON.stringify({id:broken}))
  })
  await reopen(c,2)
  assert.deepEqual(errors,[])
  console.log('two games at the same time, third tab updates, invalid entries ignored PASS')
}finally{await browser.close()}
