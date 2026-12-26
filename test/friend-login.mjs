import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'

// Only the Sites starter on localhost provides the development sign-in.
// Never start a real account login in this test.
const url='http://127.0.0.1:8852/'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const ctx=await browser.newContext({locale:'ja-JP',viewport:{width:390,height:844},hasTouch:true,isMobile:true})
await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
const p=await ctx.newPage()
p.setDefaultTimeout(36000)
const errors=[]
p.on('pageerror',error=>errors.push(error.message))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const shot=async name=>{if(process.argv.includes('shots'))await p.screenshot({path:'work/f-'+name+'.png',animations:'disabled'})}
try{
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:95000})
  await $('.friends-open').waitFor()
  await shot('guest')
  await click('.friends-open')
  await $('.friends-login').waitFor()
  const path=await $('a.player-login').getAttribute('href')
  assert.equal(new URL(path,url).searchParams.get('return_to'),'/?account=1&friends=1')
  await shot('guest-login')
  await click('a.player-login')
  await $('.my-number,.player-name input').first().waitFor()
  if(await $('.player-name input').count()){
    await $('.player-name input').fill('こはく')
    await click('.player-submit')
  }
  await $('.my-number').waitFor()
  const tag=await $('.my-number bdi').innerText()
  assert.match(tag,/^#[0-9A-F]{5}-[0-9A-F]{5}$/)
  await $('.friend-loading').waitFor({state:'hidden'})
  assert.equal(await $('.friend-retry').count(),0)
  await shot('friend-top')
  await click('.add-by-number')
  await $('#friend-tag').fill(tag)
  await click('.friend-add .primary')
  await $('.friends-dialog .notice').waitFor()
  assert.match(await $('.friends-dialog .notice').innerText(),/自分/)
  await shot('find')
  await click('.friends-dialog .modal-head [aria-label="閉じる"]')
  await click('.player-button')
  await click('a.player-exit')
  await $('.player-button:not(.personal)').waitFor()
  await click('.friends-open')
  await $('.friends-login').waitFor()
  assert.equal(await $('.my-number').count(),0)
  const settings='/?account=1&friends=1&notifications=1'
  await p.goto(new URL(settings,url).href,{waitUntil:'domcontentloaded'})
  await $('.player-guest').waitFor()
  assert.equal(new URL(await $('a.player-login').getAttribute('href'),url).searchParams.get('return_to'),settings)
  await click('a.player-login')
  await $('.push-settings').waitFor()
  assert.equal(new URL(p.url()).search,'')
  await click('.back-friends')
  await $('.my-number').waitFor()
  assert.equal(await $('.my-number bdi').innerText(),tag)
  assert.deepEqual(errors,[])
  console.log(wk?'WebKit':'Chrome','local gateway sign-in, return to friends, self check, logout and notification return path PASS')
}catch(e){
  console.log('State',(await p.locator('body').innerText()).slice(-280),errors.slice(-2))
  await shot('login-failure')
  throw e
}finally{await browser.close()}
