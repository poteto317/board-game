import assert from 'node:assert/strict'
import {browser,tap,device,errors,wk,remote,url} from './mahjong-browser-tools.mjs'

assert.ok(!remote,'Use the local test server')
const key='banbiyori-seat-v1'
const expired='0'.repeat(32)
const resume=p=>p.getByRole('button',{name:/麻雀・部屋/})
try{
  const p=await device()
  const saved=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  const store=r=>p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,r])
  let fresh
  // Only the stale tab sees the original table. The server keeps the new one.
  await p.route('**/api/room',async route=>{
    const cmd=route.request().postDataJSON()
    if(cmd.op==='create'){
      const response=await route.fetch()
      const data=await response.json()
      fresh={code:data.code,expires:data.expires,game:{kind:'mahjong'},table:data.table,token:cmd.token}
      return route.fulfill({response,json:{...data,table:expired}})
    }
    if(cmd.table===expired){
      // A second tab saved a new table just before this response arrived.
      await store(fresh)
      return route.fulfill({status:404,json:{error:'missing',message:'古い卓の期限切れ'}})
    }
    return route.continue()
  })
  await tap(p,'麻雀')
  await p.locator('dialog .mode.online').click()
  await tap(p,'部屋をつくる')
  await p.locator('.room-code').waitFor()
  await p.getByText('古い卓の期限切れ',{exact:true}).first().waitFor()
  assert.equal((await saved())?.table,fresh.table,'polling the expired table')
  await resume(p).click()
  await p.locator('.room-code').waitFor()
  await store({...fresh,table:expired})
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await resume(p).click()
  await p.getByText('古い卓の期限切れ',{exact:true}).first().waitFor()
  assert.equal((await saved())?.table,fresh.table,'resuming the expired table')
  await resume(p).click()
  await p.locator('.room-code').waitFor()
  assert.equal((await saved())?.table,fresh.table)
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','expired table cannot clear a new table with the same code')
}finally{await browser.close()}
