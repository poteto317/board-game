import {chromium,webkit} from 'playwright-core'
import {randomUUID} from 'node:crypto'
import assert from 'node:assert/strict'

const url='http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const errors=[],failures=[]
const userAgent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const shot=async(p,label)=>{if(process.argv.includes('shots'))await p.screenshot({path:'work/notify-'+label+'.png',animations:'disabled'})}
const sizes=[[320,568],[350,641],[360,720],[370,760],[390,844],[430,923],[480,690],[640,390],[730,800],[820,410],[1060,844],[1366,870]]
async function layout(p,mode){
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
    await p.waitForTimeout(130)
    const issues=await p.evaluate(()=>{
      const issues=[]
      const dialog=document.querySelector('dialog[open]')
      for(const el of dialog.querySelectorAll('.modal-panel,.friend-tools,.push-settings,.push-status,.push-topic,.friend-empty,button,small')){
        const r=el.getBoundingClientRect()
        if(r.width&&(el.scrollWidth>el.clientWidth+1||r.right>innerWidth+1||r.left<-1))issues.push(el.className+' '+Math.round(r.width))
      }
      return issues
    })
    if(issues.length)failures.push([mode,width,issues])
    if([390,320].includes(width))await shot(p,mode+'-'+width)
  }
}

async function check(mode){
  const ctx=await browser.newContext({locale:'ja-JP',isMobile:true,deviceScaleFactor:1,hasTouch:true,viewport:{width:390,height:844},
    extraHTTPHeaders:{'oai-authenticated-user-id':'qa-device-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'},
    ...mode==='ios'?{userAgent}:{}})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(url).origin?r.continue():r.abort())
  if(mode==='unsupported')await ctx.addInitScript(()=>{delete window.PushManager})
  if(mode==='denied')await ctx.grantPermissions([],{origin:new URL(url).origin})
  if(mode==='ready')await ctx.grantPermissions(['notifications'],{origin:new URL(url).origin})
  const p=await ctx.newPage()
  p.setDefaultTimeout(25000)
  p.on('pageerror',e=>errors.push(e.name))
  const click=selector=>p.locator(selector).first().click()
  const shortcut=mode==='ready'||mode==='ios'
  await p.goto(url+'?account=1&friends=1'+(shortcut?'&notifications=1':''),{waitUntil:'domcontentloaded'})
  await p.locator('.player-name input').fill('テスト')
  await click('.player-submit')
  if(!shortcut){
    await p.locator('.friend-empty').waitFor()
    await click('.push-open')
  }
  await p.locator('.push-status').filter({hasNotText:'確認中'}).waitFor()
  assert.equal(new URL(p.url()).search,'')
  const text=await p.locator('.push-settings').innerText()
  console.log(mode,text.slice(0,45))
  if(mode==='ready'){
    assert.match(text,/オンにする/)
    await click('.push-topic.requests')
    await click('.push-topic.invites')
    assert.ok(await p.locator('.push-enable').isDisabled())
    await click('.push-topic.invites')
    assert.ok(await p.locator('.push-enable').isEnabled())
    assert.equal(await p.evaluate(async()=>(await navigator.serviceWorker.ready).pushManager.getSubscription().then(s=>s===null)),true)
  }else{
    const expected={ios:/ホーム画面に追加/,denied:/許可されていません/,unsupported:/未対応/}
    assert.match(text,expected[mode])
    assert.equal(await p.locator('.push-enable').count(),0)
  }
  await layout(p,mode)
  await click('.back-friends')
  await p.locator('.my-number').waitFor()
  if(mode==='ready'){
    const close=()=>click('.friends-dialog [aria-label="閉じる"]')
    const tap=()=>ctx.serviceWorkers()[0].evaluate(async()=>{
      const windows=await self.clients.matchAll({type:'window'})
      for(const client of windows)client.postMessage({type:'banbiyori-open-friends'})
      return windows.length
    })
    await close()
    assert.equal(await tap(),1)
    await p.locator('.my-number').waitFor()
    await close()
    await click('.game-card.reversi')
    await click('.mode:not(.online)')
    await click('.cell.enabled[data-idx="19"]')
    const played=()=>p.locator('.turn-row>span').filter({hasText:'1手'}).waitFor()
    await played()
    await tap()
    await p.getByText('あとで',{exact:true}).click()
    await played()
    await tap()
    await p.getByText('一覧を開く',{exact:true}).click()
    await p.locator('.my-number').waitFor()
    await close()
    await p.locator('.resumes button').filter({hasText:'1台での対戦を再開'}).click()
    await played()
    console.log('Opening from a notification, deferring and resuming a preserved game PASS')
  }
  await ctx.close()
}

try{
  for(const m of wk?['ios','unsupported']:['ready','denied','unsupported'])await check(m)
  assert.deepEqual(failures,[])
  assert.deepEqual(errors,[])
  console.log('Permission and installation guidance, opt-in only, 320–1366px',wk?'WebKit':'Chrome','PASS')
}finally{await browser.close()}
