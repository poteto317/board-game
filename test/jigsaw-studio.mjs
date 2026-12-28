import assert from 'node:assert/strict'
import {browser,button,tap,device,memberDevice,bounds,errors,has,wk,remote} from './mahjong-browser-tools.mjs'

// Only the local test app may use this fixture. Block hosted and external generation.
if(remote){await browser.close();throw Error('Use the local test site')}
const album='マイアルバム',make='AIで絵を作る',submit='この内容で1枚作る'
async function shot(p,name){
  if(has('jigshots'))await p.screenshot({animations:'disabled',path:'work/jigsaw-'+(wk?'wk-':'')+name+'.png'})
}
const close=p=>p.locator('dialog[open]').last().getByRole('button',{name:'閉じる',exact:true}).click()
async function testStudio(width,height){
  const p=await memberDevice(width,height)
  const fixture={pictures:[],left:3,busy:false,enabled:true}
  const calls=[]
  let delay,mode='normal',opens=0
  const jpeg=await p.evaluate(async()=>{
    const img=new Image()
    img.src='/jigsaw-reef.webp'
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=1024
    canvas.getContext('2d').drawImage(img,0,0,1024,1024)
    return canvas.toDataURL('image/jpeg',0.88).split(',')[1]
  })
  await p.route('**/api/jigsaw',async route=>{
    const request=route.request(),body=request.postDataJSON()
    const answer=async(json,status=200)=>route.fulfill({status,json,headers:{'cache-control':'private,no-store'}}).catch(()=>{})
    assert.equal(request.method(),'POST')
    assert.equal(request.headers()['x-banbiyori-player'],'0123456789')
    assert.equal(new URL(request.url()).origin,new URL(p.url()).origin)
    if(mode==='signed-out')return answer({error:'signed_out'},401)
    if(mode==='changed')return answer({error:'changed'},403)
    if(body.op==='list')return answer(fixture)
    if(body.op==='make'){
      calls.push(body)
      if(mode==='wait')await new Promise(resolve=>{delay=resolve})
      if(mode==='fail')return route.abort()
      fixture.left--
      if(mode==='credits')return answer({error:'credits'},502)
      fixture.pictures.unshift({id:body.id,subject:body.subject,style:body.style,created:Date.now()})
      return answer({jpeg})
    }
    if(body.op==='open'){
      opens++
      if(mode==='open-failed')return answer({error:'bad_image'},502)
      assert.ok(fixture.pictures.some(item=>item.id===body.id))
      return answer({jpeg})
    }
    if(body.op==='remove'){
      if(mode==='remove-failed')return answer({error:'unavailable'},503)
      const i=fixture.pictures.findIndex(item=>item.id===body.id)
      assert.ok(i>=0)
      fixture.pictures.splice(i,1)
      return answer({ok:true})
    }
    throw Error('Unexpected operation')
  })
  if(width===390){
    const location=new URL(p.url())
    location.search='?account=1&jigsaw=1'
    await p.goto(location.toString(),{waitUntil:'domcontentloaded'})
    await p.getByRole('dialog',{name:'ジグソーパズル'}).waitFor()
    assert.equal(new URL(p.url()).searchParams.has('jigsaw'),false)
  }else await tap(p,'ジグソーパズル')
  await tap(p,'16ピース')
  await tap(p,make)
  await tap(p,'港町')
  await tap(p,'切り絵')
  await p.getByText(/失敗.*1回/).waitFor()
  await p.getByText(/あと3回/).waitFor()
  await bounds(p,'options')
  assert.equal(calls.length,0)
  assert.equal(await p.locator('.jig-studio input,.jig-studio textarea,[contenteditable=true]').count(),0)
  await shot(p,'studio-'+width)
  mode='wait'
  await button(p,submit).evaluate(el=>{el.click();el.click()})
  await p.getByText(/描いています/).first().waitFor()
  assert.ok(await button(p,'港町').isDisabled())
  await p.waitForTimeout(140)
  assert.equal(calls.length,1)
  assert.match(calls[0].id,/^[0-9a-f-]{36}$/)
  assert.deepEqual(calls[0],{op:'make',id:calls[0].id,subject:'town',style:'paper'})
  mode='normal'
  delay()
  await button(p,'この絵で遊ぶ').waitFor()
  await p.getByText(/保存しました/).first().waitFor()
  await bounds(p,'album')
  await shot(p,'album-'+width)
  const download=p.waitForEvent('download')
  await p.getByRole('link',{name:'端末に保存'}).click()
  assert.match((await download).suggestedFilename(),/^jigsaw-.*\.jpg$/)
  await tap(p,'この絵で遊ぶ')
  assert.equal(await button(p,'16ピース').getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('.jig-personal').getAttribute('aria-pressed'),'true')
  await tap(p,'はじめる')
  await p.locator('.jig-mat').waitFor()
  assert.equal(await p.locator('.jig-mat img').evaluate(img=>img.naturalWidth),1024)
  await close(p)
  await tap(p,'パズルを終える')
  await tap(p,'ジグソーパズル')
  fixture.enabled=false
  if(width===390){
    const confirm=p.getByRole('dialog',{name:'アルバムから削除しますか？',exact:true})
    mode='open-failed'
    await tap(p,album)
    await p.locator('.jig-studio [role=alert]').waitFor()
    await tap(p,'絵を削除')
    await confirm.waitFor()
    assert.equal(await confirm.locator('[role=alert]').count(),0,'an open error is not a deletion error')
    await tap(p,'やめる')
    await close(p)
    mode='remove-failed'
    await tap(p,album)
    await tap(p,'絵を削除')
    await tap(p,'削除する')
    await confirm.locator('[role=alert]').waitFor()
    await tap(p,'やめる')
    assert.equal(await p.locator('.jig-studio [role=alert]').count(),0,'deletion errors must not escape the dialog')
    await tap(p,'絵を削除')
    assert.equal(await confirm.locator('[role=alert]').count(),0)
    await tap(p,'やめる')
    await close(p)
    mode='normal'
  }
  await tap(p,album)
  await button(p,'この絵で遊ぶ').waitFor()
  assert.ok(opens>0)
  await tap(p,'この絵で遊ぶ')
  await tap(p,album)
  await tap(p,'絵を削除')
  await tap(p,'やめる')
  assert.equal(fixture.pictures.length,1)
  await tap(p,'絵を削除')
  await tap(p,'削除する')
  await p.getByText(/まだ絵がありません/).waitFor()
  assert.equal(fixture.pictures.length,0)
  assert.doesNotMatch(await p.locator('.jig-empty').innerText(),/最初の1枚|作れます/)
  assert.match(await p.locator('.jig-empty').innerText(),/生成は休止中/)
  await close(p)
  assert.equal(await p.locator('.jig-personal').count(),0)
  await tap(p,make)
  await p.getByText(/現在.*生成.*休止/).waitFor()
  assert.ok(await button(p,submit).isDisabled())
  await close(p)
  fixture.enabled=true
  fixture.left=0
  await tap(p,make)
  await p.getByText(/今日の生成.*上限/).waitFor()
  assert.ok(await button(p,submit).isDisabled())
  await p.locator('.jig-studio').getByRole('button',{name:album,exact:true}).click()
  await p.locator('.jig-empty').filter({hasText:/上限/}).waitFor()
  assert.doesNotMatch(await p.locator('.jig-empty').innerText(),/最初の1枚|作れます/)
  await close(p)
  assert.equal(calls.length,1)
  if(width===320){
    fixture.left=2
    const stored=Array.from({length:12},(_,i)=>({id:crypto.randomUUID(),subject:i%2?'forest':'train',
      style:'paint',created:Date.now()-i*10000}))
    fixture.pictures.push(...stored)
    await tap(p,make)
    await p.getByText(/アルバムが満杯/).waitFor()
    assert.ok(await button(p,submit).isDisabled())
    await p.locator('.jig-studio').getByRole('button',{name:album,exact:true}).click()
    await p.locator('.jig-print figcaption').filter({hasText:'山の鉄道'}).waitFor()
    await tap(p,'次の絵')
    await p.locator('.jig-print figcaption').filter({hasText:'森の動物'}).waitFor()
    await tap(p,'絵を削除')
    await tap(p,'削除する')
    await p.locator('.jig-print figcaption').filter({hasText:'山の鉄道'}).waitFor()
    assert.equal(fixture.pictures.length,11)
    assert.equal(fixture.pictures[1].id,stored[2].id)
    assert.equal(calls.length,1)
  }
  if(width===390){
    fixture.left=2
    mode='fail'
    await tap(p,make)
    await p.getByText(/あと2回/).waitFor()
    await tap(p,submit)
    await p.locator('.jig-studio [role=alert]').filter({hasText:/アルバム/}).waitFor()
    assert.equal(await p.getByText(/今日はあと/).count(),0)
    await close(p)
    mode='credits'
    await tap(p,make)
    await p.getByText(/あと2回/).waitFor()
    await tap(p,submit)
    await p.locator('.jig-studio [role=alert]').filter({hasText:/クレジット/}).waitFor()
    assert.equal(await p.getByText(/今日はあと/).count(),0)
    await p.locator('.jig-studio').getByRole('button',{name:'再読み込み'}).click()
    await p.getByText(/あと1回/).waitFor()
    assert.equal(calls.length,3)
    await close(p)
    mode='wait'
    delay=null
    await tap(p,make)
    await p.getByText(/あと1回/).waitFor()
    await tap(p,submit)
    await p.getByText(/描いています/).first().waitFor()
    await p.waitForTimeout(120)
    assert.equal(calls.length,4)
    await close(p)
    await tap(p,'子猫の花屋さん')
    delay()
    await p.waitForTimeout(220)
    assert.equal(await button(p,'子猫の花屋さん').getAttribute('aria-pressed'),'true')
    assert.equal(await p.locator('.jig-personal').count(),0)
    await tap(p,album)
    await button(p,'この絵で遊ぶ').waitFor()
    await p.evaluate(()=>{new BroadcastChannel('banbiyori-player-exit').postMessage('close')})
    await p.locator('.jig-studio').waitFor({state:'detached'})
    assert.equal(await p.locator('img[src^="data:image/jpeg"]').count(),0)
  }
  if(width===320||width===1366){
    // A missed cross-tab event must not keep another player's picture visible.
    if(width===1366){
      fixture.pictures.push({id:crypto.randomUUID(),subject:'train',style:'paint',created:Date.now()})
      await tap(p,album)
    }
    await tap(p,'この絵で遊ぶ')
    assert.equal(await p.locator('.jig-personal').count(),1)
    if(width===320){
      mode='signed-out'
      await tap(p,album)
    }else{
      await tap(p,album)
      await button(p,'この絵で遊ぶ').waitFor()
      await tap(p,'絵を削除')
      mode='changed'
      await tap(p,'削除する')
    }
    await p.locator('.jigsaw-dialog').first().waitFor({state:'detached',timeout:3000})
    assert.equal(await p.locator('.jig-personal,img[src^="data:image/jpeg"],a[download]').count(),0)
  }
  assert.deepEqual(errors,[])
  await p.context().close()
  console.log('PASS: studio, saved picture, replay, delete, limits',width)
}
try{
  const guest=await device(390,844)
  await tap(guest,'ジグソーパズル')
  assert.equal(await button(guest,make).count(),0)
  await guest.getByText(/ログインしてAI/).first().waitFor()
  const link=guest.locator('.jig-login a')
  assert.match(await link.getAttribute('href'),/^\/signin-with-chatgpt\?return_to=%2F%3Faccount%3D1%26jigsaw%3D1$/)
  await guest.context().close()
  for(const [w,h] of [[390,844],[320,568],[1366,820]])await testStudio(w,h)
}finally{await browser.close()}
