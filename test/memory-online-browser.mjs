// node --experimental-strip-types test/memory-online-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'
import {rank} from '../lib/daifugo/cards.ts'

const f=await fixture()
const game=p=>p.locator('.game-card.memory')
const choose=(p,name)=>p.locator('.modes.memory').getByText(name,{exact:true})
const card=(p,i)=>p.locator('.mm-slot').nth(i)
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/memory-qa/'+name+(wk?'-wk':'')+'.png'}):null
const close=p=>p.locator('.mm-game .modal-head [aria-label="閉じる"]').click()
async function resume(p){
  await p.locator('.lobby button').filter({hasText:/対戦に戻る|神経衰弱に戻る/}).first().click()
  await card(p,23).waitFor()
}
async function desk(code){
  const row=await f.db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()
  return JSON.parse(row.state)
}
async function faces(p,n){
  await p.waitForFunction(n=>document.querySelectorAll('.mm-front').length===n,n)
}
function gate(){
  const {promise,resolve}=Promise.withResolvers()
  return {promise,resolve}
}

async function numbered(a,b){
  await game(a).click()
  await choose(a,'部屋をつくる').click()
  const code=await a.locator('.room-code b').innerText()
  await game(b).click()
  await choose(b,'部屋に参加').click()
  const form=b.locator('dialog[open] .join-form')
  await form.locator('input').fill(code)
  await form.locator('button').click()
  for(const p of [a,b])await card(p,23).waitFor()
  return code
}

async function undeliveredVote(){
  const a=await f.device(),b=await f.device()
  const code=await numbered(a,b)
  await button(a,'投了').click()
  await button(a,'投了する').click()
  await b.locator('.mm-summary').waitFor()
  const reconnect=gate()
  await b.route('**/api/room',async route=>{
    if(route.request().postDataJSON().op==='rematch')return route.abort()
    await reconnect.promise
    return route.fallback()
  })
  try{
    await button(b,'もう一度').click()
    await b.locator('.mm-alert').getByText(/再接続/).waitFor()
  }finally{reconnect.resolve()}
  await b.locator('.mm-alert').getByText(/再接続/).waitFor({state:'detached'})
  assert.deepEqual((await desk(code)).votes,[])
  // No subsequent vote may advance the revision and release a stale seat.
  await b.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
  await game(b).waitFor()
  assert.equal(await b.locator('.resumes button').filter({hasText:'神経衰弱'}).count(),0,
    'a fresh read releases the provisional seat even if the revision is unchanged')
  await a.close()
  await b.close()
}

async function guests(){
  const a=await f.device(),b=await f.device(null,844,390)
  await numbered(a,b)
  assert.equal(await card(b,0).getAttribute('aria-disabled'),'true')
  await card(a,0).click()
  await faces(b,1)
  await close(a)
  await button(a,'ホームに戻る').click()
  await a.locator('.resumes button').filter({hasText:'神経衰弱'}).first().click()
  await faces(a,1)
  assert.equal(await card(a,0).getAttribute('aria-label'),await card(b,0).getAttribute('aria-label'))
  await button(a,'投了').click()
  await button(a,'投了する').click()
  await b.locator('.mm-summary').waitFor()
  await button(a,'もう一度').click()
  await a.locator('.mm-summary').getByText('相手の返事を待っています').waitFor()
  await a.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
  await a.locator('.resumes button').filter({hasText:'神経衰弱'}).first().click()
  await a.locator('.mm-game').waitFor()
  assert.equal(await a.locator('.mm-stats,.mm-score,.mm-slot').count(),0,'a guest cannot reopen the past result')
  await a.getByText('再戦の返事を待っています').waitFor()
  await b.getByText('相手が再戦を希望しています。').waitFor()
  await button(b,'もう一度').click()
  for(const p of [a,b])await card(p,23).waitFor()
  assert.equal(await card(b,0).getAttribute('aria-disabled'),'false')
  await button(b,'投了').click()
  await button(b,'投了する').click()
  for(const p of [a,b]){
    await p.locator('.mm-summary').waitFor()
    await p.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
    assert.equal(await p.locator('.resumes button').filter({hasText:'神経衰弱'}).count(),0)
    assert.ok(await p.evaluate(()=>!Object.keys(localStorage).some(k=>k.startsWith('banbiyori-memory')||k==='banbiyori-seat-v1')))
    await p.close()
  }
  console.log('guest code, resume, resign OK')
}

async function seatConflict(actor,loseReply){
  // Either the first answer is lost or a second screen updates the saved
  // seat. In both cases the join changes the expiry at an old revision.
  const release=gate()
  let first=true,seatRejected=false
  const a=await f.device(actor,390,844,{async after(data,res){
    if(first&&data.op==='save'&&data.entries.some(e=>e.key==='banbiyori-seat-v1'&&e.value)){
      first=false
      assert.equal(res.status,200)
      if(!loseReply){
        await f.db.prepare('UPDATE player_records SET revision=revision+1 WHERE owner=? AND key=?')
          .bind(actor.owner,'banbiyori-seat-v1').run()
        return
      }
      await release.promise
      return 'drop'
    }
    if(data.op==='save'&&data.entries.some(e=>e.key==='banbiyori-seat-v1')&&res.status===409)seatRejected=true
  }})
  const b=await f.device()
  try{
    await numbered(a,b)
    release.resolve()
    await a.locator('.mm-game').getByText(/この部屋に戻れない/).waitFor()
    assert.ok(seatRejected)
    await close(a)
    const confirm=a.getByRole('dialog',{name:'ホームに戻りますか？'})
    assert.doesNotMatch(await confirm.innerText(),/ホームから.*戻れます/)
    await confirm.getByText(/この部屋に戻れない/).waitFor()
    await button(a,'続ける').click()
    await a.locator('.mm-game').getByText(/この部屋に戻れない/).waitFor()
    await card(a,0).click()
    await faces(b,1)
    await button(b,'投了').click()
    await button(b,'投了する').click()
    await a.locator('.mm-summary').getByText('対戦成績を保存しました').waitFor()
    const arena=a.locator('.mm-game')
    assert.doesNotMatch(await arena.innerText(),/保存できませんでした|再試行/)
    await arena.getByText(/復帰先/).waitFor()
    await a.route('**/api/room',route=>route.request().postDataJSON().op==='rematch'
      ?route.fulfill({status:409,json:{error:'noRematch',message:'再戦できません。'}})
      :route.fallback())
    await button(a,'もう一度').click()
    await arena.getByText('再戦できません。').waitFor()
    await arena.getByText('対戦成績を保存しました').waitFor()
    assert.equal(await arena.getByText(/復帰先/).count(),1)
    console.log('seat conflict, saved score and replay refusal stay independent')
  }finally{release.resolve();await a.close();await b.close()}
}

async function members(aa,bb){
  let code,hold=true,drop=true,delayScore=false
  const score=gate(),allowSave=gate()
  const stale=gate(),release=gate(),dropped=gate()
  const a=await f.device(aa,390,844,{motion:true,async after(data,res){
    if(delayScore&&data.op==='save'&&data.entries?.some(e=>e.key.startsWith('banbiyori-memory-v1-'))){
      score.resolve()
      await allowSave.promise
    }
    if(data.mm!==1||!res.ok)return
    const room=await res.clone().json()
    if(data.op==='invite')code=room.code
    if(data.op==='read'&&hold&&room.board.open.length===1){
      hold=false
      stale.resolve()
      await release.promise
    }
    if(data.op==='move'&&drop&&room.board.open.length===2){
      drop=false
      dropped.resolve()
      return 'drop'
    }
  }})
  const retry=gate()
  let replayed=false
  const b=await f.device(bb,960,720,{async after(data,res){
    if(data.mm!==1||!res.ok)return
    if(data.op==='rematch'){
      assert.equal((await res.clone().json()).round,2)
      replayed=true
      return 'drop'
    }
    if(replayed&&data.op==='read')await retry.promise
  }})
  try{
    await game(a).click()
    await choose(a,'フレンドを招待').click()
    await a.locator('.choose-game').click()
    assert.equal(await a.locator('.friend-game.memory').getAttribute('aria-pressed'),'true')
    await a.locator('.send-invite').click()
    await a.locator('.friend-wait').waitFor()
    await b.locator('.friends-open').click()
    await b.locator('.accept-invite').click()
    for(const p of [a,b])await card(p,23).waitFor()
    const {deck}=(await desk(code)).match
    const pair=deck.findIndex((card,i)=>i>0&&rank(card)===rank(deck[0]))
    await card(a,0).click()
    await faces(a,1)
    await faces(b,1)
    await stale.promise
    await card(a,pair).click()
    await dropped.promise
    await a.locator('.mm-alert').getByText(/再接続/).waitFor()
    await faces(b,2)
    assert.match(await b.locator('.mm-score>span').first().innerText(),/1組/)
    assert.equal(await b.locator('.mm-left b').textContent(),'11組')
    await capture(b,'opponent')
    release.resolve()
    for(const p of [a,b]){
      await p.waitForFunction(()=>document.querySelectorAll('.mm-slot.taken').length===2)
      await p.locator('.mm-alert').waitFor({state:'detached'})
      await faces(p,0)
      assert.match(await p.locator('.mm-score>span').first().innerText(),/1組/)
    }
    const current=(await desk(code)).match
    assert.equal(current.attempts,1)
    assert.deepEqual(current.scores,[1,0])
    assert.equal(current.turn,0)
    console.log('lost second reply and late read recovered')
    const next=current.taken.indexOf(false)
    await card(a,next).click()
    await faces(b,1)
    await close(a)
    await button(a,'ホームに戻る').click()
    await a.reload()
    await resume(a)
    await faces(a,1)
    await button(b,'投了').click()
    await button(b,'投了する').click()
    for(const p of [a,b]){
      await p.locator('.mm-summary').getByText('対戦成績を保存しました').waitFor()
      assert.match(await p.locator('.mm-summary h3').innerText(),p===a?/あなたの勝ち/:/相手の勝ち/)
    }
    await button(a,'もう一度').click()
    await b.getByText('相手が再戦を希望しています。').waitFor()
    await a.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
      origin:location.origin,data:{type:'banbiyori-open-friends'}
    })))
    const notice=a.getByRole('dialog',{name:'フレンドからのお知らせ'})
    await notice.waitFor()
    await button(b,'もう一度').click()
    // The server already started round two. Leave before any poll can
    // confirm the lost vote. Friends can also show an invitation, so check
    // the actual saved seat as well as the visible resume flow.
    await b.locator('.mm-alert').getByText(/再接続/).waitFor()
    await b.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
    await game(b).waitFor()
    retry.resolve()
    const saved=await f.db.prepare('SELECT value FROM player_records WHERE owner=? AND key=?')
      .bind(bb.owner,'banbiyori-seat-v1').first()
    assert.equal(JSON.parse(saved?.value??'null')?.code,code)
    await resume(b)
    for(const p of [a,b])await card(p,23).waitFor()
    await notice.getByText('あとで').click({timeout:4000})
    await notice.waitFor({state:'detached'})
    assert.equal(await card(a,0).getAttribute('aria-disabled'),'true')
    await card(b,0).click()
    await faces(a,1)
    assert.equal((await desk(code)).round,2)
    delayScore=true
    await button(a,'投了').click()
    await button(a,'投了する').click()
    await score.promise
    const seat=p=>p.locator('.resumes button').filter({hasText:'神経衰弱'})
    const home=p=>p.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
    await home(a)
    await game(a).waitFor()
    allowSave.resolve()
    await b.locator('.mm-summary').getByText('対戦成績を保存しました').waitFor()
    // End the friendship in this isolated database, so the old room now
    // rejects replay without changing the room revision.
    await f.db.prepare('DELETE FROM friendships WHERE id=(SELECT friendship FROM rooms WHERE code=?)').bind(code).run()
    await button(b,'もう一度').click()
    await b.locator('.mm-alert').getByText(/再戦できません/).waitFor()
    await home(b)
    await game(b).waitFor()
    assert.deepEqual(await Promise.all([a,b].map(p=>seat(p).count())),[0,0],
      'home drops finished seats on save confirmation and on a definitive replay refusal')
    for(const p of [a,b]){
      await p.locator('.results-open').click()
      await p.locator('.result-game.memory').click()
      await p.locator('.result-book [data-mode=online]').click()
      await p.locator('.past-game.memory').first().waitFor()
      assert.equal(await p.locator('.past-game.memory').count(),2)
      assert.match(await p.locator('.result-scope span').innerText(),/2試合/)
      assert.equal(await p.locator('.result-games button').count(),15)
      assert.equal(await p.locator('.result-games button').evaluateAll(els=>new Set(els.map(e=>e.offsetTop)).size),2)
      await capture(p,p===a?'results-phone':'results-pc')
      await p.close()
    }
    console.log('invitation, saved seats, rematch and scores OK')
  }finally{release.resolve();retry.resolve();allowSave.resolve()}
}

const deadline=setTimeout(()=>{throw Error('memory online test stuck')},140000)
try{
  await undeliveredVote()
  await guests()
  const [a,b]=await f.friends()
  await members(a,b)
  await seatConflict(a,true)
  await seatConflict(b,false)
}finally{clearTimeout(deadline);await f.close()}
