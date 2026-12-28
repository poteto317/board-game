import assert from 'node:assert/strict'
import {verifyPokerLock} from './poker-controls.mjs'
import {browser,button,tap,bounds,device,errors,url,remote,wk,has} from './mahjong-browser-tools.mjs'

const table=p=>p.locator('main.pk-table')
const ply=p=>table(p).getAttribute('data-ply')
const qr=p=>p.locator('.room-code b')
const dialog=p=>p.locator('dialog[open]').last()
const cards=p=>p.locator('.pk-hand .df-face').evaluateAll(nodes=>nodes.map(c=>c.getAttribute('aria-label')))
const variant=has('draw')?'5カードドロー':'テキサスホールデム'
async function hostRoom(p){
  await tap(p,'ポーカー')
  await p.locator('.modes.poker .online').click({timeout:4000})
  await tap(dialog(p),variant)
  await tap(dialog(p),has('bot')?'3人':'2人')
  if(!remote)await verifyPokerLock(p,'create')
  await tap(p,'部屋をつくる')
  await qr(p).waitFor()
  const code=await qr(p).innerText()
  assert.match(code,/^[0-9]{6}$/)
  await p.locator('.qr').waitFor()
  assert.match(await p.locator('.waiting').innerText(),new RegExp(variant))
  await bounds(p,'pk-waiting')
  return code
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
  assert.equal(data.view.hand.length,has('draw')?5:2)
  assert.equal(data.names.length,has('bot')?3:2)
  assert.ok(data.view.shown.every(s=>s===null))
  for(const k of ['hands','participants','token','state','match','deck','discard','hidden']){
    assert.ok(!(k in data)&&!(k in data.view),k)
  }
}

// Accept a real move locally, drop its response, then let an older poll
// complete. Controls must remain locked until a fresh revision arrives.
async function loseResponse(p){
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
    if(op==='move'){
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
      assert.ok(accepted)
      const stale=p.waitForResponse(r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op==='read')
      release.resolve()
      await (await stale).finished()
      assert.equal(await p.locator('.pk-actions [data-action]:enabled').count(),0)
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
  const loseVote=has('lost-vote')
  let held=false,version,retrying=false,applied=false
  await second.route('**/api/room',async r=>{
    const data=r.request().postDataJSON()
    if(!held&&data.op==='next'){
      held=true
      version=data.version
      await send.promise
    }else if(loseVote&&data.op==='next'){
      retrying=true
      const reply=await r.fetch()
      applied=reply.ok()&&(await reply.json()).round===2
      return r.abort('failed')
    }else if(retrying&&data.op==='read')return r.abort('failed')
    await r.continue()
  })
  const isVote=r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op==='next'
  const firstSent=second.waitForRequest(r=>r.url().endsWith('/api/room')&&r.postDataJSON().op==='next')
  const conflict=second.waitForResponse(isVote)
  try{
    await tap(second,'次のハンド')
    await firstSent
    await tap(first,'次のハンド')
    await button(first,'ほかの人を待っています').waitFor()
    // A poll reveals the other person's vote before the retry is made.
    if(loseVote)await second.getByText(/1 \/ 2人/).waitFor({timeout:6000})
  }finally{send.resolve()}
  const stale=await conflict
  assert.equal(stale.status(),409)
  assert.equal(stale.request().postDataJSON().version,version)
  if(loseVote){
    await second.getByText(/通信できません。接続/).last().waitFor({timeout:6000})
    assert.ok(applied)
    await tap(second,'ホームに戻る')
    await second.locator('.lobby').waitFor()
    await second.unroute('**/api/room')
    const resume=second.getByRole('button',{name:/ポーカー・部屋/})
    assert.equal(await resume.count(),1,'再送が成立したゲストが次のハンドに復帰できる')
    await resume.click()
  }
  for(const p of [first,second])await p.locator('main.pk-table[data-round="2"]').waitFor({timeout:9000})
}

async function resumeGuest(p){
  const before=await cards(p)
  await tap(p,'ボードゲーム ホーム')
  assert.match(await dialog(p).innerText(),/フォールド/)
  await tap(dialog(p),'戻る')
  await p.locator('.lobby').waitFor()
  await p.getByRole('button',{name:/ポーカー・部屋/}).click()
  await table(p).waitFor()
  assert.deepEqual(await cards(p),before)
}

async function play(users){
  for(const p of users){
    await table(p).waitFor()
    assert.match(await p.locator('.pk-bar').innerText(),new RegExp('あなたは'+(users.indexOf(p)+1)+'番席'))
    assert.equal(await button(p,'ヒント').count(),0)
    assert.equal(await p.locator('.pk-seat').count(),has('bot')?3:2)
    assert.match(await table(p).innerText(),new RegExp(variant))
  }
  const a=await cards(users[0]),b=await cards(users[1])
  assert.ok(a.length&&b.length&&!a.some(x=>b.includes(x)))
  const moves=p=>table(p).locator('[data-action="call"]:enabled,[data-action="check"]:enabled,[data-action="draw"]:enabled').first()
  if(!has('bot')){
    await resumeGuest(users[1])
    await bounds(users[0],'pk-host')
    await bounds(users[1],'pk-guest')
  }
  let n=0
  while(n<60){
    const ready=await Promise.any(users.map(async p=>{
      await moves(p).or(p.locator('.pk-end')).first().waitFor({timeout:35000})
      return p
    }))
    if(await ready.locator('.pk-end').count())break
    const p=ready,old=await ply(p)
    const recover=has('race')&&!remote&&!n?await loseResponse(p):null
    if(await moves(p).getAttribute('data-action')==='draw')await table(p).locator('.pk-hand button').first().click()
    await moves(p).click()
    if(await p.getByRole('dialog',{name:'オールインしますか？'}).count())await tap(dialog(p),'全額を出す')
    if(recover)await recover()
    await p.waitForFunction(l=>document.querySelector('main.pk-table')?.dataset.ply!==l,old,{timeout:30000})
    if(++n>=2&&has('quick')){
      console.log('Guest turns matched')
      return
    }
  }
  assert.ok(n>=2&&n<60)
  for(const p of users)await p.locator('.pk-end').waitFor({timeout:30000})
  for(const p of users)assert.match(await p.locator('.pk-bar').innerText(),new RegExp('あなたは'+(users.indexOf(p)+1)+'番席'))
  const endings=await Promise.all(users.map(p=>p.locator('.pk-standing').allTextContents()))
  assert.deepEqual(endings[0],endings[1])
  if(has('race')&&!remote)await simultaneousVotes(users)
  else{
    await tap(users[0],'次のハンド')
    await button(users[0],'ほかの人を待っています').waitFor()
    await users[1].getByText(/1 \/ 2人/).waitFor()
    if(!remote){
      const voter=users[0]
      await tap(voter,'ホームに戻る')
      await voter.locator('.lobby').waitFor()
      const resume=voter.getByRole('button',{name:/ポーカー・部屋/})
      assert.equal(await resume.count(),1)
      if(!has('away')){
        await resume.click()
        await voter.locator('.pk-vote-wait').waitFor()
        assert.equal(await voter.locator('.pk-end,.pk-best,.pk-hand,.pk-standing,.pk-log,.df-face').count(),0)
        assert.equal(await button(voter,'履歴').count(),0)
      }
    }
    await tap(users[1],'次のハンド')
    if(has('away')&&!remote){
      await users[1].locator('main.pk-table[data-round="2"]').waitFor()
      await users[0].getByRole('button',{name:/ポーカー・部屋/}).click()
    }
    for(const p of users)await p.locator('main.pk-table[data-round="2"]').waitFor()
  }
  for(const p of users)assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('poker'))),[])
}

try{
  const host=await device(),guest=await device(320,700)
  const code=await hostRoom(host)
  await join(guest,code)
  await play([host,guest])
  assert.deepEqual(errors,[])
  console.log('ポーカー・招待と2端末の対戦 OK',variant,wk?'WebKit':'Chrome')
}finally{await browser.close()}
