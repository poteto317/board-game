import assert from 'node:assert/strict'
import {browser,button,tap,bounds,device,leave,errors,url,remote,wk,has} from './mahjong-browser-tools.mjs'

// Keep a read from before the discard in flight. The room accepts the
// move, but its response gets lost and the older read returns afterwards.
async function loseDiscardResponse(q){
  const pending=Promise.withResolvers(),release=Promise.withResolvers()
  const endpoint='**/api/room'
  let accepted=false
  const intercept=async route=>{
    const {op}=route.request().postDataJSON()
    if(op==='read'){
      const response=await route.fetch()
      pending.resolve(response.ok())
      await release.promise
      return route.fulfill({response})
    }
    if(op==='move'){
      accepted=(await route.fetch()).ok()
      return route.abort('failed')
    }
    return route.continue()
  }
  const refresh=()=>q.evaluate(()=>window.dispatchEvent(new Event('online')))
  await q.route(endpoint,intercept)
  await refresh()
  const timeout=setTimeout(()=>pending.resolve(false),8000)
  try{assert.equal(await pending.promise,true,'a read is in flight')}finally{clearTimeout(timeout)}
  return async()=>{
    try{
      await q.getByText(/通信できません。接続/).first().waitFor()
      assert.equal(accepted,true)
      const exposed=await q.locator('.hg-open,.hg-mark,.hg-mark-note,.hg-panel').count()
      const delayed=q.waitForResponse(r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op==='read')
      release.resolve()
      await (await delayed).finished()
      await q.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
      assert.equal(exposed,0,'hide advice after a lost response')
      assert.equal(await button(q,'手牌ガイド').count(),0,'an older read cannot restore advice')
    }finally{
      release.resolve()
      await q.unroute(endpoint,intercept)
    }
    await refresh()
    await q.locator('.mj-river .mj-face').first().waitFor()
    await tap(q,'手牌ガイド')
    await q.locator('.hg-strip').waitFor()
    assert.equal(await q.locator('.hg-strip .mj-face').count(),13)
    assert.equal(await q.locator('.hg-cut').count(),0)
    await tap(q,'対局に戻る')
  }
}

try{
  const denied=!remote&&has('quota')
  const conflict=!remote&&has('conflict')
  const count=remote||denied||conflict?2:4
  let staleTicks=0
  const recover=Promise.withResolvers()
  const p=await device()
  const users=[p]
  await tap(p,'設定')
  const hints=p.getByRole('switch',{name:'ヒント',exact:true})
  await hints.click()
  assert.equal(await hints.getAttribute('aria-checked'),'false')
  await tap(p,'閉じる')
  await tap(p,'麻雀')
  await p.locator('dialog .mode.online').click()
  await tap(p,count+'人')
  await tap(p,'部屋をつくる')
  await p.locator('.room-code').waitFor()
  const code=await p.locator('.room-code b').innerText()
  assert.match(code,/^[0-9]{6}$/)
  await p.locator('.qr').waitFor()
  for(let i=1;i<count;i++){
    const q=await device()
    users.push(q)
    if(i===1){
      // A second device has already advanced the CPUs while this device
      // still sees the previous tick. The server rejects that stale revision.
      if(conflict)await q.route('**/api/room',async route=>{
        const {op}=route.request().postDataJSON()
        if(op==='tick')staleTicks++
        if(op==='read'&&staleTicks)await recover.promise
        if(op!=='join')return route.continue()
        const response=await route.fetch()
        const data=await response.json()
        await route.fulfill({response,json:{...data,tick:true,version:data.version-1}})
      })
      if(denied)await q.addInitScript(()=>{
        const write=Storage.prototype.setItem
        Storage.prototype.setItem=function(key,value){
          if(!window.storageRestored&&(key==='banbiyori-seat-v1'||key.startsWith('seat-')))throw new DOMException('full','QuotaExceededError')
          write.call(this,key,value)
        }
      })
      await q.goto(url+'?room='+code,{waitUntil:'domcontentloaded'})
      await q.locator('dialog .join-form button').click()
    }else{
      await q.getByRole('textbox',{name:'6桁の部屋番号'}).fill(code)
      await tap(q,'参加する')
    }
    await q.locator(i===count-1?'.mj-rack':'.room-code').waitFor()
    if(conflict&&i===1){
      // Inspect both sides of the conflict, regardless of poll timing.
      try{
        await q.locator('.mj-table').getByText(/接続を確認しています/).first().waitFor()
        assert.equal(await button(q,'手牌ガイド').count(),0)
      }finally{recover.resolve()}
      await button(q,'手牌ガイド').waitFor()
    }
  }
  for(const [i,q] of users.entries()){
    await q.locator('.mj-rack').waitFor()
    assert.equal(await q.locator('.mj-rack .mj-face').count(),i?13:14)
    assert.equal(await button(q,'手牌ガイド').count(),1,'every seat can open its own guide')
    assert.equal(await button(q,'待った').count(),0)
    assert.equal(await button(q,'ヒント').count(),0)
  }
  const faces=(q,selector)=>q.locator(selector+' .mj-face').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
  const observer=users[3]
  if(observer){
    assert.equal(await p.evaluate(()=>localStorage.getItem('banbiyori-hints')),'off')
    assert.equal(await observer.evaluate(()=>localStorage.getItem('banbiyori-hints')),null)
    await tap(p,'手牌ガイド')
    if(await p.locator('.hg-mark-btn').count()){
      assert.deepEqual(await faces(p,'.hg-strip'),await faces(p,'.mj-rack'))
      const cut=await faces(p,'.hg-cut')
      await tap(p,'卓で印をつける')
      assert.deepEqual(await faces(p,'.hg-mark'),cut)
      assert.equal(await p.locator('.mj-rack .selected,.mj-river .mj-face').count(),0)
    }else await tap(p,'対局に戻る')
    await tap(observer,'手牌ガイド')
    await observer.locator('.hg-strip').waitFor()
    assert.deepEqual(await faces(observer,'.hg-strip'),await faces(observer,'.mj-rack'))
    assert.equal(await observer.locator('.hg-cut').count(),0)
    await observer.locator('.hg-more').click()
    await observer.locator('.yk-detail').waitFor()
    await observer.route('**/api/room',r=>r.abort('failed'))
    await observer.evaluate(()=>window.dispatchEvent(new Event('online')))
    await observer.locator('.hg-panel').getByText(/接続を確認/).waitFor()
    assert.equal(await observer.locator('.yk-detail,.hg-panel .mj-face,.hg-choices').count(),0)
    await observer.unroute('**/api/room')
    // The simulated outage can be shorter than the double-tap guard.
    // Open the re-created button with a distinct keyboard gesture.
    await observer.evaluate(()=>window.dispatchEvent(new Event('online')))
    await observer.locator('.hg-strip').waitFor()
    assert.deepEqual(await faces(observer,'.hg-strip'),await faces(observer,'.mj-rack'))
    assert.equal(await observer.locator('.yk-detail').count(),0)
    await observer.locator('.hg-more').press('Enter')
    await observer.locator('.yk-detail').waitFor()
  }
  const other=users[1]
  const compare=async()=>{
    const faces=sel=>other.locator(sel+' .mj-face').evaluateAll(els=>els.map(e=>e.getAttribute('aria-label')))
    const tiles=await faces('.mj-rack')
    assert.ok(tiles.length>=13)
    assert.deepEqual(await faces('.yk-hand'),tiles)
  }
  const inspect=!denied&&!conflict
  let moves=0
  if(inspect){
    other.on('request',request=>{
      if(request.url().endsWith('/api/room')&&request.method()==='POST'&&request.postDataJSON()?.op==='move')moves++
    })
    await tap(other,'役一覧')
    await other.locator('.yk-card').first().click()
    await compare()
    if(!remote){
      await other.route('**/api/room',r=>r.abort('failed'))
      await other.evaluate(()=>window.dispatchEvent(new Event('online')))
      await other.locator('.mj-table').getByText(/接続を確認しています/).first().waitFor()
      assert.equal(await other.locator('.yk-hand').count(),0,'hide stale comparison during a connection loss')
      await other.locator('.yk-detail').getByText(/接続を確認/).waitFor()
    }
  }
  await p.locator('.mj-rack button').first().click()
  if(observer){
    await tap(p,'手牌ガイド')
    if(await p.locator('.hg-mark-btn').count())await tap(p,'卓で印をつける')
    else await tap(p,'対局に戻る')
  }
  const resume=observer?await loseDiscardResponse(p):undefined
  await tap(p,'この牌を切る')
  if(resume)await resume()
  if(inspect&&!remote){
    await p.locator('.mj-river .mj-face').first().waitFor()
    await other.unroute('**/api/room')
    await other.evaluate(()=>window.dispatchEvent(new Event('online')))
  }
  await Promise.all(users.map(q=>q.locator('.mj-river .mj-face').first().waitFor()))
  if(observer){
    await observer.locator('.yk-detail').waitFor({state:'detached'})
    assert.equal(await observer.locator('.hg-cut').count(),0)
    if(await observer.locator('.hg-strip').count())
      assert.deepEqual(await faces(observer,'.hg-strip'),await faces(observer,'.mj-rack'))
    else assert.equal(await observer.locator('.hg-call,.hg-win').count()>0,true)
    await tap(observer.locator('.hg-panel'),'閉じる')
    assert.equal(await p.locator('.hg-mark').count(),0)
  }
  if(inspect){
    await compare()
    assert.equal(await other.locator('.yk-detail').getByText(/接続を確認/).count(),0)
    await tap(other,'対局へ戻る')
    assert.equal(moves,0)
    assert.equal(await other.locator('dialog.yk-index').count(),0)
  }
  if(conflict)assert.equal(staleTicks,1,'Read the current version after a conflicting tick')
  assert.equal(await other.locator('.room-storage-warning').count(),0)
  await leave(other)
  await other.getByRole('button',{name:/麻雀・部屋/}).click()
  await other.locator('.mj-river .mj-face').first().waitFor()
  await bounds(other,'online')
  const away=has('away')
  if(away)await leave(p)
  await tap(other,'投了')
  await tap(other,'投了する')
  if(away){
    await other.locator('.mj-finish').waitFor()
    await p.locator('.resumes button').click()
    await p.locator('.mj-finish,.lobby .notice').first().waitFor()
    assert.equal(await p.locator('.mj-finish,.mj-table,.resumes button').count(),0)
    assert.match(await p.locator('.lobby .notice').innerText(),/終了/)
    assert.equal(new URL(p.url()).searchParams.has('room'),false)
    console.log('no Mahjong record after leaving the table')
  }
  for(const q of users){
    if(away&&q===p)continue
    await q.locator('.mj-finish').waitFor()
    assert.deepEqual(await q.evaluate(()=>Object.keys(localStorage).filter(k=>/^(seat-|banbiyori-(?:seat|mj)-)/.test(k))),[])
    await tap(q,'ホームへ')
    await q.locator('.lobby').waitFor()
    assert.equal(await q.locator('.resumes button').count(),0)
  }
  await other.reload({waitUntil:'domcontentloaded'})
  await other.locator('.lobby').waitFor()
  assert.equal(await other.locator('.mj-rack,.resumes button').count(),0)
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome',count,'guests, link and number, seats, discard, reconnect and result')
}finally{await browser.close()}
