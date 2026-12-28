import {assertLobbyGames} from './lobby-games.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {browser,button,tap,bounds,device,leave,errors,url,remote,wk,has} from './mahjong-browser-tools.mjs'

const table=p=>p.locator('main.df-table')
const getStage=p=>table(p).getAttribute('data-stage')
const qr=p=>p.locator('.room-code b')
const dialog=p=>p.locator('dialog[open]').last()
const close=p=>tap(dialog(p),'閉じる')
const cards=p=>p.locator('.df-hand button').evaluateAll(bs=>bs.map(b=>Number(b.dataset.card)))
const filter=['8切り','5飛ばし','大富豪の交換']
async function hostRoom(p){
  await tap(p,'大富豪')
  await p.locator('.modes.daifugo .online').click()
  await tap(p,'3人')
  await dialog(p).locator('.df-picker').click()
  await tap(dialog(p),'シンプル')
  for(const name of filter){
    await dialog(p).getByRole('searchbox').fill(name)
    await dialog(p).getByRole('switch',{name,exact:true}).click()
  }
  await tap(dialog(p),'適用する')
  await tap(p,'部屋をつくる')
  await qr(p).waitFor()
  const code=await qr(p).innerText()
  assert.match(code,/^[0-9]{6}$/)
  await p.locator('.qr').waitFor()
  await bounds(p,'df-waiting')
  await tap(p,'ローカルルールを確認')
  await checkRules(p)
  return code
}
async function checkRules(p){
  const list=dialog(p).locator('.df-rule b')
  await list.first().waitFor()
  assert.deepEqual((await list.allTextContents()).sort(),filter.slice().sort())
  assert.equal(await dialog(p).getByRole('switch').count(),0)
  await close(p)
}
async function join(p,code){
  const packet=p.waitForResponse(res=>new URL(res.url()).pathname==='/api/room'&&
    res.request().postDataJSON()?.op==='join',{timeout:30000})
  if(has('link')){
    await p.goto(url+'?room='+code,{waitUntil:'domcontentloaded'})
    await p.locator('dialog .join-form button').click()
  }else{
    await p.getByRole('textbox',{name:'6桁の部屋番号'}).fill(code)
    await tap(p,'参加する')
  }
  const resp=await packet
  assert.ok(resp.ok())
  const data=await resp.json()
  assert.equal(data.seat,1)
  assert.equal(data.view.hand.length,17)
  assert.equal(data.names.length,3)
  for(const k of ['hands','participants','token','state','match','trades','discard','hidden']){
    assert.ok(!(k in data)&&!(k in data.view),k)
  }
}
// Accept a real move locally, drop its response, then let an older poll
// complete. Controls must remain locked until a fresh revision arrives.
async function loseResponse(p,operation='move'){
  const pending=Promise.withResolvers(),release=Promise.withResolvers()
  const endpoint='**/api/room'
  let accepted=false,submissions=0
  const intercept=async route=>{
    const op=route.request().postDataJSON().op
    if(op==='read'){
      const response=await route.fetch()
      pending.resolve(response.ok())
      await release.promise
      if(!p.isClosed())return route.fulfill({response}).catch(e=>{if(!p.isClosed()&&!/already handled/.test(e.message))throw e})
    }
    if(op===operation){
      submissions++
      accepted=(await route.fetch()).ok()
      return route.abort('failed')
    }
    return route.continue()
  }
  const refresh=()=>p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await p.route(endpoint,intercept)
  await refresh()
  const timeout=setTimeout(()=>pending.resolve(false),8500)
  try{assert.ok(await pending.promise)}finally{clearTimeout(timeout)}
  return async()=>{
    try{
      await p.getByText(/通信できません。接続/).last().waitFor()
      if(operation==='resign')assert.equal(await button(dialog(p),'投了する').isEnabled(),false)
      assert.ok(accepted)
      const stale=p.waitForResponse(r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op==='read')
      release.resolve()
      await (await stale).finished()
      assert.equal(await p.locator('.df-actions button:enabled').count(),0)
      assert.equal(submissions,1)
    }finally{
      release.resolve()
      await p.unroute(endpoint,intercept)
    }
    await refresh()
  }
}

// Force the second vote to reach the server with the same revision as
// the first. Both clicks are intentional, even though the votes overlap.
async function simultaneousVotes([first,second]){
  const send=Promise.withResolvers()
  let held=false,version
  await second.route('**/api/room',async r=>{
    const data=r.request().postDataJSON()
    if(!held&&data.op==='next'){
      held=true
      version=data.version
      await send.promise
    }
    await r.continue()
  })
  const isVote=r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op==='next'
  const firstSent=second.waitForRequest(r=>r.url().endsWith('/api/room')&&r.postDataJSON().op==='next')
  const conflict=second.waitForResponse(isVote)
  try{
    await tap(second,'次のゲーム')
    await firstSent
    await tap(first,'次のゲーム')
    await button(first,'ほかの人を待っています').waitFor()
  }finally{send.resolve()}
  const stale=await conflict
  assert.equal(stale.status(),409)
  assert.equal(stale.request().postDataJSON().version,version)
  for(const p of [first,second])await p.locator('main.df-table[data-round="2"]').waitFor({timeout:9000})
}
async function round(users){
  const stop=remote||has('quick')?2:Infinity
  let played=0
  for(let i=0;i<220;i++){
    const stages=await Promise.all(users.map(getStage))
    if(stages.every(s=>s==='end'))break
    const actor=stages.findIndex(s=>s==='play')
    if(actor===-1){
      await new Promise(resolve=>setTimeout(resolve,450))
      continue
    }
    const p=users[actor]
    const ply=await table(p).getAttribute('data-ply')
    if(!remote&&has('retire')&&!played){
      const recover=await loseResponse(p,'resign')
      await tap(p,'投了')
      await tap(dialog(p),'投了する')
      await recover()
      await p.waitForFunction(n=>document.querySelector('main.df-table').dataset.ply!==n,ply)
      await p.locator('dialog[open]').waitFor({state:'detached'})
      assert.equal(await button(p,'投了').count(),0)
      return
    }
    const recover=!remote&&has('lost')&&!played?await loseResponse(p):undefined
    const card=p.locator('.df-hand button:not(:disabled)').first()
    if(await card.count())await card.click()
    if(await button(p,'出す').isEnabled())await tap(p,'出す')
    else await tap(p,'パス')
    if(recover)await recover()
    await p.waitForFunction(n=>document.querySelector('main.df-table').dataset.ply!==n,ply)
    if(++played>=stop)break
  }
  assert.ok(played>=2)
  if(Number.isFinite(stop))return
  for(const p of users){
    await p.locator('.df-standings').waitFor()
    assert.equal(await p.locator('.df-standings li').count(),3)
  }
  assert.deepEqual(await users[0].locator('.df-standings li').allTextContents(),await users[1].locator('.df-standings li').allTextContents())
  if(has('race')&&!remote)return simultaneousVotes(users)
  await tap(users[0],'次のゲーム')
  await button(users[0],'ほかの人を待っています').waitFor()
  await users[1].getByText(/1\/2人/).waitFor()
  await tap(users[1],'次のゲーム')
  for(const p of users)await p.locator('main.df-table[data-round="2"]').waitFor()
}
try{
  const page=await device(),guest=await device(320,680)
  await assertLobbyGames(page)
  const code=await hostRoom(page)
  await join(guest,code)
  for(const p of [page,guest]){
    await table(p).waitFor()
    assert.equal(await p.locator('.df-seat').count(),3)
    assert.equal(await button(p,'ヒント').count(),0)
  }
  assert.equal(await guest.getByRole('button',{name:/ローカルルール/}).count(),1)
  await guest.locator('.df-tag').click()
  await checkRules(guest)
  const seen=await cards(page),held=await cards(guest)
  assert.equal(seen.length,18)
  assert.equal(held.length,17)
  assert.equal(new Set([...seen,...held]).size,35)
  await bounds(guest,'df-guest')
  await leave(guest)
  await tap(guest,'大富豪')
  assert.match(await dialog(guest).locator('.df-picker').innerText(),/にぎやか/)
  await close(guest)
  await guest.getByRole('button',{name:/大富豪・部屋/}).click()
  await table(guest).waitFor()
  assert.deepEqual(await cards(guest),held)
  await round([page,guest])
  await guest.reload({waitUntil:'domcontentloaded'})
  await guest.locator('.lobby').waitFor()
  assert.equal(await guest.getByRole('button',{name:/大富豪・部屋/}).count(),0)
  assert.deepEqual(errors,[])
  const manifest=await readFile('android/AndroidManifest.xml','utf8')
  assert.ok(Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])>=26,'大富豪を含む版')
  console.log('大富豪・ゲスト参加、共通ルール、配札、再接続、対戦 OK',wk?'WebKit':'Chrome')
}finally{await browser.close()}
