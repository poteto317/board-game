// Opt-in integration test. A temporary Chrome profile receives its own
// real Web Push messages via the local Worker. Never target a live Site.
import {chromium} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'

const origin='http://127.0.0.1:8820'
if(!process.argv.includes('--send-to-test-profile'))throw Error('Specify --send-to-test-profile to test real delivery')
const screens=process.argv.includes('shots')
const browser=await chromium.launch({channel:'chrome'})
const config=()=>({locale:'ja-JP',timezoneId:'Asia/Tokyo',isMobile:true,hasTouch:true,viewport:{width:390,height:844},
  extraHTTPHeaders:{'oai-authenticated-user-id':'qa-notify-'+randomUUID(),'oai-authenticated-user-email':'push@example.invalid'}})
const sender=await browser.newContext({...config(),serviceWorkers:'block'})
const receiver=await chromium.launchPersistentContext('',{
  ...config(),channel:'chrome',headless:true,serviceWorkers:'allow',ignoreDefaultArgs:['--disable-background-networking']
})
const errors=[]
for(const ctx of [sender,receiver]){
  ctx.setDefaultTimeout(42000)
  ctx.setDefaultNavigationTimeout(70000)
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  ctx.on('page',page=>page.on('pageerror',e=>errors.push(e.name)))
  ctx.on('response',r=>{
    if(r.status()>=400&&r.url().startsWith(origin+'/api/'))console.log('API status',new URL(r.url()).pathname,r.status())
  })
}
const click=(p,selector)=>p.locator(selector).first().click()
const wait=(p,selector)=>p.locator(selector).first().waitFor()
const shot=async(p,label)=>{if(screens)await p.screenshot({path:'work/push-'+label+'.png',animations:'disabled'})}
const close=p=>click(p,'.friends-dialog .modal-head [aria-label="閉じる"]')
const current=p=>p.evaluate(async()=>{
  const reg=await navigator.serviceWorker.ready
  const sub=await reg.pushManager.getSubscription()
  return sub?new URL(sub.endpoint).hostname:null
})
async function setup(ctx,name){
  const p=await ctx.newPage()
  await p.goto(origin+'/?account=1&friends=1',{waitUntil:'domcontentloaded'})
  await p.locator('.player-name input').fill(name)
  await click(p,'.player-submit')
  await wait(p,'.friend-empty')
  return p
}
async function openInbox(){
  const p=await receiver.newPage()
  await p.goto(origin+'/?account=1&friends=1',{waitUntil:'domcontentloaded'})
  await wait(p,'.my-number')
  return p
}
async function received(type){
  const tag='banbiyori-'+type
  // Check that Chrome woke the worker with NO origin pages, then inspect
  // the displayed notifications from a separate, scriptless test document.
  if(type!=='test'){
    for(let i=0;i<115&&phase!=='running';i++)await delay(250)
    noGamePages()
    assert.equal(phase,'running')
  }
  const observer=await receiver.newPage()
  try{
    await observer.route(origin+'/qa-read-empty.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Push test</title>'}))
    await observer.goto(origin+'/qa-read-empty.html')
    for(let i=0;i<50;i++){
      const list=await observer.evaluate(async tag=>{
        const reg=await navigator.serviceWorker.getRegistration('/')
        const notifications=await reg.getNotifications({tag})
        const result=notifications.map(item=>({title:item.title,body:item.body,kind:item.data?.kind}))
        for(const item of notifications)item.close()
        return result
      },tag)
      if(list.length){
        assert.equal(list.length,1)
        assert.equal(list[0].kind,type)
        assert.ok(!JSON.stringify(list).includes('つばめ'))
        console.log('Notification',type,list[0].title,'PASS')
        return list[0]
      }
      await delay(500)
    }
    throw Error('No notification for '+type)
  }finally{await observer.close()}
}
const noGamePages=()=>assert.equal(receiver.pages().filter(p=>p.url().startsWith(origin)).length,0)
// The disposable Chrome profile is isolated from the desktop browser.
// A stopped job can leave a stale Playwright reference. Check the actual
// running status and its absence from the browser targets, not the wrapper.
const blank=await receiver.newPage()
const workerControl=await receiver.newCDPSession(blank)
let phase='initial'
workerControl.on('ServiceWorker.workerVersionUpdated',evt=>{
  for(const v of evt.versions)if(v.scriptURL===origin+'/sw.js'){
    phase=v.runningStatus
  }
})
await workerControl.send('ServiceWorker.enable')
async function stopReceiver(){
  noGamePages()
  assert.ok(receiver.serviceWorkers().every(w=>w.url()===origin+'/sw.js'))
  await workerControl.send('ServiceWorker.stopAllWorkers')
  for(let i=0;i<45&&phase!=='stopped';i++)await delay(100)
  const {targetInfos}=await workerControl.send('Target.getTargets')
  assert.equal(targetInfos.filter(x=>x.type==='service_worker'&&x.url===origin+'/sw.js').length,0)
  assert.equal(phase,'stopped')
  console.log('Zero game tabs, zero active receivers')
}
let a,b
try{
  await receiver.grantPermissions(['notifications'],{origin})
  ;[a,b]=await Promise.all([setup(sender,'つばめ'),setup(receiver,'ひばり')])
  const number=await b.locator('.my-number bdi').innerText()
  await shot(b,'inbox')
  await click(b,'.push-open')
  await wait(b,'.push-enable,.push-error')
  await shot(b,'off')
  assert.equal(await b.locator('.push-error').count(),0)
  assert.equal(await current(b),null)
  await click(b,'.push-enable')
  await wait(b,'.push-test,.push-error')
  assert.equal(await b.locator('.push-error').count(),0)
  console.log('New registration',await current(b))
  await shot(b,'on')
  await click(b,'.push-test:enabled')
  await b.locator('.push-saved,.push-error').filter({hasText:/テスト|送れません|エラー|登録が切れ/}).waitFor()
  await shot(b,'test')
  assert.equal(await b.locator('.push-error').count(),0)
  await received('test')
  await b.close()
  await stopReceiver()
  await click(a,'.add-by-number')
  await a.locator('#friend-tag').fill(number)
  await click(a,'.friend-add button[type=submit]')
  await click(a,'.request-friend')
  await wait(a,'.friend-row.outgoing')
  const request=await received('request')
  noGamePages()
  assert.match(request.title,/フレンド申請/)
  b=await openInbox()
  await click(b,'.accept-request')
  await wait(b,'.friend-row.friend')
  await wait(a,'.friend-row.friend')
  await click(b,'.push-open')
  await wait(b,'.push-test')
  await click(b,'.push-topic.requests')
  await wait(b,'.push-topic.requests[aria-checked=false]')
  await shot(b,'invites-only')
  for(const [kind,title] of Object.entries({shogi:'将棋',go:'囲碁',chess:'チェス',gomoku:'五目並べ',reversi:'リバーシ',mahjong:'麻雀'})){
    await b.close()
    await stopReceiver()
    await click(a,'.choose-game')
    await click(a,'.friend-game.'+kind)
    await click(a,'.send-invite')
    await wait(a,'.friend-wait')
    const invite=await received('invite')
    noGamePages()
    assert.equal(invite.title,title+'の対戦に招待されました')
    await click(a,'.friend-wait .primary')
    b=await openInbox()
    await wait(b,'.friend-row.received')
    assert.ok((await b.locator('.friend-row.received').innerText()).includes(title))
    await shot(b,'received-'+kind)
    await click(b,'.decline-invite')
    await wait(b,'.friend-row.friend')
    await click(a,'.friends-open')
    await wait(a,'.friend-row.friend .choose-game')
  }
  await click(b,'.push-open')
  await wait(b,'.push-test')
  assert.equal(await b.locator('.push-topic.requests').getAttribute('aria-checked'),'false')
  await click(b,'.push-topic.invites')
  await wait(b,'.push-enable:disabled')
  assert.equal(await b.locator('.push-topic[aria-checked=true]').count(),0)
  assert.equal(await current(b),null)
  await click(b,'.push-topic.invites')
  await click(b,'.push-enable')
  await wait(b,'.push-test')
  await click(b,'.push-disable')
  await wait(b,'.push-enable')
  assert.equal(await current(b),null)
  await click(b,'.push-enable')
  await wait(b,'.push-test')
  await close(b)
  await click(b,'.player-button')
  await b.route('**/signout-with-chatgpt**',r=>r.fulfill({status:200,body:'logout complete'}))
  await click(b,'a.player-exit')
  await b.waitForURL(/signout-with-chatgpt|account=out/)
  await b.goto(origin,{waitUntil:'domcontentloaded'})
  await wait(b,'.friends-open')
  assert.equal(await current(b),null)
  assert.deepEqual(errors,[])
  console.log('All 6 closed-page invitations and request, worker restarted for each, invite deep-link, category persisted, disable, re-enable and logout PASS')
}catch(e){
  for(const p of [a,b])if(p&&!p.isClosed()){
    console.log('State',(await p.locator('body').innerText().catch(()=>'-')).slice(-280))
    await shot(p,p===a?'sender-error':'receiver-error')
  }
  console.log('Page errors',errors.slice(-3))
  throw e
}finally{
  await receiver.close()
  await browser.close()
}
