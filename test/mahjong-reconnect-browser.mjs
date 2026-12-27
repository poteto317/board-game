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
  // A legacy tab cannot give the new guest its table or seat.
  await p.route('**/api/room',async route=>{
    const cmd=route.request().postDataJSON()
    if(cmd.op==='create'){
      const response=await route.fetch()
      const data=await response.json()
      fresh={code:data.code,expires:data.expires,game:{kind:'mahjong'},table:data.table,token:cmd.token}
      return route.fulfill({response,json:{...data,table:expired}})
    }
    if(cmd.table===expired){
      // An outdated client writes another seat just before the reply.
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
  await p.locator('.lobby').waitFor()
  assert.equal(await resume(p).count(),0)
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.locator('.lobby').waitFor()
  assert.equal(await saved(),null)
  assert.equal(await resume(p).count(),0)
  await p.unroute('**/api/room')
  await tap(p,'麻雀')
  await p.locator('dialog .mode.online').click()
  await tap(p,'部屋をつくる')
  await p.locator('.room-code').waitFor()
  assert.equal(await saved(),null)
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('dialog .join-form').waitFor()
  assert.equal(await p.locator('.room-code,.resumes button').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','old or reloaded guest credentials do not open a room')
}finally{await browser.close()}
