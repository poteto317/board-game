import assert from 'node:assert/strict'
import {browser,button,tap,bounds,device,leave,errors,url,remote,wk,has} from './mahjong-browser-tools.mjs'

try{
  const denied=!remote&&has('quota')
  const conflict=!remote&&has('conflict')
  const count=remote||denied||conflict?2:4
  let staleTicks=0
  const p=await device()
  const users=[p]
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
  }
  for(const [i,q] of users.entries()){
    await q.locator('.mj-rack').waitFor()
    assert.equal(await q.locator('.mj-rack .mj-face').count(),i?13:14)
    assert.equal(await button(q,'待った').count(),0)
    assert.equal(await button(q,'ヒント').count(),0)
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
  await tap(p,'この牌を切る')
  if(inspect&&!remote){
    await p.locator('.mj-river .mj-face').first().waitFor()
    await other.unroute('**/api/room')
    await other.evaluate(()=>window.dispatchEvent(new Event('online')))
  }
  await Promise.all(users.map(q=>q.locator('.mj-river .mj-face').first().waitFor()))
  if(inspect){
    await compare()
    assert.equal(await other.locator('.yk-detail').getByText(/接続を確認/).count(),0)
    await tap(other,'対局へ戻る')
    assert.equal(moves,0)
    assert.equal(await other.locator('dialog.yk-index').count(),0)
  }
  if(conflict)assert.equal(staleTicks,1,'Read the current version after a conflicting tick')
  if(denied)await other.locator('.room-storage-warning').waitFor()
  await leave(other)
  await other.getByRole('button',{name:/麻雀・部屋/}).click()
  await other.locator('.mj-river .mj-face').first().waitFor()
  if(denied){
    await other.evaluate(()=>{window.storageRestored=true})
    await other.locator('.room-storage-warning button').click()
    await other.locator('.room-storage-warning').waitFor({state:'detached'})
    await other.reload({waitUntil:'domcontentloaded'})
    await other.locator('.mj-river .mj-face').first().waitFor()
    const keys=await other.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('banbiyori-seat-v1'))).sort())
    assert.deepEqual(keys,['code','expires','game','table','token'])
  }
  await bounds(other,'online')
  await tap(other,'投了')
  await tap(other,'投了する')
  for(const q of users)await q.locator('.mj-finish').waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome',count,'guests, link and number, seats, discard, reconnect and result')
}finally{await browser.close()}
