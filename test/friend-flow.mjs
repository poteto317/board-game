import {randomUUID} from 'node:crypto'
import {verifyPokerLock} from './poker-controls.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {games} from '../lib/game.ts'
import {roomTitles as titles} from '../lib/roomKinds.ts'
import {state,press,handshake,finishMatch,lostRematch,quit} from './hockey-network.mjs'

// Only a local Worker can receive these synthetic Sites identities.
const url='http://127.0.0.1:8820/'
const origin=new URL(url).origin
const wk=process.argv.includes('webkit')
const shots=process.argv.includes('shots')
const mixedPoker=process.argv.includes('mixed')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const alice='qa-'+randomUUID(),bob='qa-'+randomUUID()
const errors=[],pages=[]
const open=(p,s)=>p.locator(s).first().waitFor()
const click=(p,s)=>p.locator(s).first().click()
const close=p=>click(p,'.friends-dialog [aria-label="閉じる"]')
const visible=(p,s,text)=>p.locator(s).filter({hasText:text}).first().waitFor()
const shot=async(p,label)=>{
  if(shots)await p.screenshot({path:'work/ff-'+label+'.png',animations:'disabled'})
}
const sleepForPaint=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
const headers=id=>id?{'oai-authenticated-user-id':id,'oai-authenticated-user-email':'friend@example.invalid'}:{}
async function device(id,width=390){
  const ctx=await browser.newContext({locale:'ja-JP',timezoneId:'Asia/Tokyo',isMobile:true,hasTouch:true,deviceScaleFactor:1,
    viewport:{width,height:844},extraHTTPHeaders:headers(id),serviceWorkers:process.argv.includes('shell')?'allow':'block'})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const p=await ctx.newPage()
  pages.push(p)
  p.setDefaultTimeout(26000)
  p.setDefaultNavigationTimeout(65000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url+'api/'))console.log('API',new URL(r.url()).pathname,r.status())})
  await p.goto(url+'?account=1',{waitUntil:'domcontentloaded'})
  return p
}
const name='すもももももももものうち'
async function signup(p){
  await p.locator('.player-name input').fill(name)
  await click(p,'.player-submit')
  await open(p,'.player-button.personal')
  await click(p,'.friends-open')
  await open(p,'.friend-empty')
  const tag=await p.locator('.my-number bdi').innerText()
  assert.match(tag,/^#[A-F0-9]{5}-[A-F0-9]{5}$/)
  await close(p)
  return tag
}
const pair=async(a,b)=>{
  const [ta,tb]=await Promise.all([signup(a),signup(b)])
  assert.notEqual(ta,tb)
  await click(a,'.friends-open')
  await click(a,'.add-by-number')
  await a.locator('#friend-tag').fill(tb.replace(/[#-]/g,'').toLowerCase())
  await click(a,'.friend-add button[type=submit]')
  await visible(a,'.friend-found',tb)
  await shot(a,'found')
  await click(a,'.request-friend')
  await visible(a,'.friend-row.outgoing',tb)
  await shot(a,'sent')
  await close(a)
  await visible(b,'.friend-news',ta)
  await shot(b,'home')
  await click(b,'.friend-news button')
  await visible(b,'.friend-row.incoming',ta)
  await shot(b,'request')
  await click(b,'.accept-request')
  await visible(b,'.friend-row.friend',ta)
  await close(b)
  await click(a,'.friends-open')
  await visible(a,'.friend-row.friend',tb)
  await shot(a,'list')
  await close(a)
  console.log('Same name, distinct tags, exact search and unsolicited request on recipient lobby, approve PASS')
  return [ta,tb]
}
async function send(a,kind,fromGame=false){
  if(fromGame){
    await click(a,'.game-card.'+kind)
    if(kind==='go')await a.locator('.sizes').getByText('13路').click()
    await click(a,'.mode-friend')
  }else await click(a,'.friends-open')
  await click(a,'.friend-row.friend .choose-game')
  if(!fromGame)await click(a,'.friend-game.'+kind)
  assert.equal(await a.locator('.friend-game.'+kind).getAttribute('aria-pressed'),'true')
  if(kind==='go'){
    if(!fromGame)await a.locator('.sizes').getByText('13路').click()
    await visible(a,'.send-invite','13路')
  }
  if(kind==='poker'){
    await a.getByRole('button',{name:'5カードドロー',exact:true}).click()
    await a.getByRole('button',{name:mixedPoker?'3人':'2人',exact:true}).click()
    if(mixedPoker)await click(a,'.pk-form .level.easy')
  }
  if(kind==='daifugo'){
    await a.getByRole('button',{name:'3人',exact:true}).click()
    await click(a,'.df-picker')
    await a.getByRole('button',{name:'定番',exact:true}).click()
    await a.getByRole('button',{name:'適用する',exact:true}).click()
  }
  if(kind==='poker')await verifyPokerLock(a,'invite')
  await shot(a,'select-'+kind)
  await click(a,'.send-invite')
  if(kind==='tag'){
    await open(a,'.tg-wait')
    assert.equal(await a.locator('.tg-wait .room-code,.tg-wait .qr,.tg-share').count(),0)
    assert.doesNotMatch(a.url(),/[?&](room|match)=/)
    return
  }
  await open(a,'.friend-wait')
  assert.equal(await a.locator('.qr,.room-code').count(),0)
  assert.match(a.url(),/\?match=[a-f0-9-]+$/)
  await shot(a,'waiting-'+kind)
}
async function ready(b,kind){
  await click(b,'.friends-open')
  await visible(b,'.friend-row.received',titles[kind])
  if(kind==='go')await visible(b,'.friend-row.received','13路')
  await shot(b,'invite-'+kind)
}
const match=async(p,tag)=>{
  await visible(p,'.match-opponent',tag)
  await visible(p,'.match-mode','フレンド対戦')
  assert.ok(!p.url().includes('room='))
}
const saved=p=>p.locator('.player-button i[data-status=saved]').waitFor({state:'attached'})
const home=async p=>{
  await click(p,'.match-actions .row .sub:last-child')
  await open(p,'.player-button.personal')
  await saved(p)
}
async function flow(){
  const a=await device(alice,390),b=await device(bob,360)
  const [ta,tb]=await pair(a,b)
  const both=fn=>Promise.all([a,b].map(fn))
  const moves={go:[84],shogi:[56,47],gomoku:[112],chess:[52,36],reversi:[19]}
  for(const kind of games){
    await send(a,kind,['go','chess','shogi'].includes(kind))
    await visible(a,'.friend-wait',tb)
    if(kind==='reversi'){
      await visible(b,'.friend-news',titles[kind])
      await shot(b,'invite-banner')
      await a.reload({waitUntil:'domcontentloaded'})
      await open(a,'.friend-wait')
      await click(a,'.friend-wait .primary')
      await open(a,'.player-button.personal')
      await click(a,'.friends-open')
      await click(a,'.resume-invite')
      await open(a,'.friend-wait')
    }
    await ready(b,kind)
    await click(b,'.accept-invite')
    await Promise.all([match(a,tb),match(b,ta)])
    if(kind==='chess'){
      await b.reload({waitUntil:'domcontentloaded'})
      await match(b,ta)
    }
    if(kind==='go')assert.equal(await a.locator('.board-frame .cell').count(),169)
    await shot(b,'match-'+kind)
    for(const i of moves[kind])await click(a,'.cell.enabled[data-idx="'+i+'"]')
    if(kind==='go')await click(a,'.confirm-point button')
    await both(p=>p.getByText('1手',{exact:true}).first().waitFor())
    await click(a,'.match-actions .row .sub:nth-last-child(2)')
    await click(a,'dialog .danger')
    await both(p=>open(p,'.result-link'))
    await both(async p=>{
      await click(p,'.result-link')
      await visible(p,'.past-opponent',p===a?tb:ta)
      assert.deepEqual(await p.locator('.counters b').allTextContents(),p===a?['0','1','0']:['1','0','0'])
      await click(p,'.result-book .modal-head .icon')
      await home(p)
    })
    console.log(kind,'invite, accept, play, correct result for each account PASS')
  }
  await click(a,'.friends-open')
  await click(a,'.friend-row.friend .unfriend')
  await click(a,'.remove-friend')
  await open(a,'.friend-empty')
  await click(b,'.friends-open')
  await open(b,'.friend-empty')
  await both(async p=>assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k!=='banbiyori-player-mode')),[]))
  console.log('Removal affects both accounts, no friend data in guest storage PASS')
}
async function hockeyTransfer(){
  const [a,b]=await Promise.all([device(alice),device(bob)])
  await pair(a,b)
  await send(a,'hockey',true)
  await ready(b,'hockey')
  await click(b,'.accept-invite')
  await Promise.all([a,b].map(p=>state(p,'standby')))
  await handshake(a,b)
  const memberURL=b.url()
  // The next packet from a changed login cannot control the old seat. A
  // pending response in that page must not restore the previous arena.
  await b.context().setExtraHTTPHeaders(headers(alice))
  await open(b,'.player-screen .player-login')
  await state(a,'paused')
  assert.equal(await b.locator('.hk-online,.friend-wait,.hk-save').count(),0)
  await b.context().close()
  const fresh=await device(bob)
  await visible(fresh,'.friend-news','対戦中')
  await click(fresh,'.friend-news button')
  await state(fresh,'paused')
  assert.equal(new URL(fresh.url()).searchParams.get('match'),new URL(memberURL).searchParams.get('match'))
  await handshake(a,fresh,true)
  await press(a,'一時停止')
  await state(fresh,'paused')
  await press(fresh,'試合を終了')
  await press(fresh,'終了してホームへ')
  await state(a,'closed')
  await press(a,'ホームに戻る')
  await open(a,'.game-card.hockey')
  console.log('Changed session hidden. Original participant rejoined same rink PASS')
}

async function replayHockey(p,score){
  await click(p,'.past-game.hockey .hk-past-tools button')
  const d=p.locator('dialog.hk-replay[open]')
  const bar=d.getByRole('slider',{name:'再生位置'})
  await bar.waitFor()
  await bar.press('End')
  const result=await d.locator('.hk-tally b').allTextContents()
  assert.deepEqual(result,score.map(String))
  const max=Number(await bar.getAttribute('max'))
  await bar.press('ArrowLeft')
  assert.equal(await bar.inputValue(),String(max-1))
  await d.locator('.hk-scene').first().click()
  assert.ok(Number(await bar.inputValue())<max)
  await click(p,'.hk-replay [aria-label="閉じる"]')
  assert.equal(await p.locator('.past-game.hockey').count(),1)
}

async function hockeyRematch(){
  const [a,b]=await Promise.all([device(alice),device(bob,375)])
  await Promise.all([signup(a),signup(b)])
  await click(a,'.game-card.hockey')
  await click(a,'.modes.hockey .mode.online')
  const number=await a.locator('.room-code b').innerText()
  assert.match(number,/^\d{6}$/)
  await b.locator('.join-form input').fill(number)
  await click(b,'.join-form button')
  await handshake(a,b)
  const scores=await finishMatch(a,b)
  for(const p of [a,b])await visible(p,'.hk-save','成績とリプレイを保存しました')
  await press(b,'もう一度対戦')
  await visible(b,'.hk-actions','相手の返事を待っています')
  await lostRematch(a)
  await state(b,'standby')
  await quit(a,b)
  for(const p of [a,b]){
    await click(p,'.results-open')
    await click(p,'.result-game.hockey')
    await click(p,'.result-modes [data-mode=online]')
    await open(p,'.past-game.hockey')
    await replayHockey(p,scores[p===a?0:1])
    assert.equal(await p.locator('.past-game.hockey').count(),1)
  }
  console.log('Member room number rematch after a lost reply PASS')
}

async function tagCandidates(){
  const [a,b,c]=await Promise.all([device(alice),device(bob,375),device('qa-'+randomUUID(),340)])
  const [host,same]=await pair(a,b)
  const other=await signup(c)
  await click(c,'.friends-open')
  await click(c,'.add-by-number')
  await c.locator('#friend-tag').fill(host)
  await click(c,'.friend-add button[type=submit]')
  await click(c,'.request-friend')
  await open(c,'.friend-row.outgoing')
  await close(c)
  await click(a,'.friends-open')
  await click(a,'.accept-request')
  await a.locator('.friend-row.friend').nth(1).waitFor()
  await close(a)
  await click(a,'.game-card.tag')
  await click(a,'.tg-new')
  const code=(await a.locator('.tg-wait .room-code').innerText()).replace(/\D/g,'')
  await b.locator('.join-form input').fill(code)
  await click(b,'.join-form button')
  await a.locator('.tg-seat').nth(1).waitFor()
  await click(a,'.tg-add')
  const candidates=a.locator('.tg-invite .tg-person')
  await visible(a,'.tg-invite .tg-person',other)
  assert.equal(await candidates.count(),1)
  assert.equal(await candidates.filter({hasText:same}).count(),0)
  await click(b,'.tg-leave')
  await click(b,'.tg-confirm .danger')
  await visible(a,'.tg-invite .tg-person',same)
  assert.equal(await candidates.count(),2)
  await candidates.filter({hasText:same}).locator('button').click()
  await visible(a,'.tg-pending',same)
  // A deadline frees the seat without changing the revision. Use the
  // recipient's decline to advance the real Worker immediately and expose
  // the post-decline revision for both reads (no ten-minute wall clock).
  let before,after
  const expiry=async route=>{
    if(route.request().postDataJSON().op!=='read')return route.fallback()
    const response=await route.fetch(),room=await response.json()
    if(room.waiting===1){room.version++;before=room.version}
    else after=room.version
    await route.fulfill({response,json:room})
  }
  await a.route('**/api/room',expiry)
  await a.waitForResponse(r=>r.url()===url+'api/room'&&before!==undefined)
  await ready(b,'tag')
  await click(a,'.tg-add')
  await visible(a,'.tg-invite .tg-person',other)
  assert.equal(await candidates.count(),1)
  await click(b,'.decline-invite')
  await a.locator('.tg-pending').waitFor({state:'detached'})
  assert.equal(after,before)
  await a.unroute('**/api/room',expiry)
  const again=candidates.filter({hasText:same})
  await again.waitFor({timeout:8000})
  await again.locator('button').click()
  await visible(a,'.tg-pending',same)
  await click(a,'.tg-pending .link')
  await a.locator('.tg-pending').waitFor({state:'detached'})
  await click(a,'.tg-leave')
  await click(a,'.tg-confirm .danger')
  await open(a,'.game-card.tag')
  console.log('Same-name member by code excluded, still-eligible friend visible, re-invited at unchanged revision and revoked PASS')
}

async function tag(){
  const [a,b,c,d]=await Promise.all([device(alice),device(bob,375),device('qa-'+randomUUID(),320),device('qa-'+randomUUID(),486)])
  const [host]=await pair(a,b)
  await Promise.all([c,d].map(async p=>{
    await signup(p)
    await click(p,'.friends-open')
    await click(p,'.add-by-number')
    await p.locator('#friend-tag').fill(host)
    await click(p,'.friend-add button[type=submit]')
    await click(p,'.request-friend')
    await open(p,'.friend-row.outgoing')
    await close(p)
  }))
  await click(a,'.friends-open')
  for(let i=0;i<2;i++)await click(a,'.accept-request')
  await a.locator('.friend-row.friend').nth(2).waitFor()
  await close(a)
  let blockSave=true
  await a.route('**/api/player',async route=>{
    const cmd=route.request().method()==='POST'?route.request().postDataJSON():null
    if(blockSave&&cmd?.op==='save'&&cmd.entries.some(e=>e.key==='banbiyori-seat-v1'))return route.abort()
    return route.fallback()
  })
  await send(a,'tag',true)
  const retry=a.locator('.tg-wait .tg-save-warning button')
  await retry.waitFor({timeout:6500})
  blockSave=false
  await retry.click()
  await retry.waitFor({state:'detached'})
  await a.locator('.tg-save-warning').waitFor({state:'detached'})
  for(let n=1;n<=2;n++){
    await click(a,'.tg-add')
    await click(a,'.tg-invite-friend:not(:disabled)')
    await a.locator('.tg-wait .tg-pending').nth(n).waitFor()
  }
  await shot(a,'tag-wait')
  await a.getByRole('button',{name:'30秒',exact:true}).click()
  await a.locator('.tg-time [aria-pressed=true]').filter({hasText:'30秒'}).waitFor()
  await Promise.all([b,c,d].map(p=>ready(p,'tag')))
  const interrupted=new Set([b,c])
  for(const p of [b,c])await p.route('**/api/room',async route=>{
    if(route.request().postDataJSON().op!=='acceptInvite'||!interrupted.delete(p))return route.fallback()
    // Fail before the write on one phone and after the commit on another.
    if(p===b)return route.fulfill({status:503,contentType:'application/json',json:{error:'unavailable'}})
    const response=await route.fetch()
    assert.equal(response.status(),200)
    return route.abort()
  })
  await Promise.all([b,c,d].map(p=>click(p,'.accept-invite')))
  for(const p of [b,c,d]){
    await open(p,'.tg-wait .tg-seat:nth-child(4)')
    assert.equal(await p.locator('.tg-wait .room-code,.tg-share,.tg-add').count(),0)
    assert.ok(!p.url().includes('room='))
    await click(p,'.tg-ready')
    await open(p,'.tg-ready[aria-pressed=true]')
    await p.waitForTimeout(1150)
  }
  assert.equal(interrupted.size,0)
  await click(a,'.tg-start')
  const all=[a,b,c,d]
  await Promise.all(all.map(p=>open(p,'.tag-arena')))
  await shot(c,'tag-same-name')
  await c.getByRole('button',{name:'退出メニュー'}).click()
  await click(c,'.tg-pause .link')
  await saved(c)
  await c.reload({waitUntil:'domcontentloaded'})
  await click(c,'.resumes .link')
  await open(c,'.tag-arena')
  // One player comes back only after time runs out. The first read must
  // contain all information needed to save their result, even offline.
  await d.getByRole('button',{name:'退出メニュー'}).click()
  await click(d,'.tg-pause .link')
  await saved(d)
  await Promise.all([a,b,c].map(p=>p.locator('.tg-finish').waitFor({timeout:46000})))
  let reads=0
  await d.route('**/api/room',r=>++reads===1?r.fallback():r.abort())
  await click(d,'.resumes .link')
  await open(d,'.tg-finish')
  assert.equal(reads,1)
  assert.equal(new Set(await Promise.all(all.map(p=>p.locator('.tag-arena').getAttribute('data-it')))).size,1)
  const flags=await Promise.all(all.map(p=>p.locator('.tg-medal').innerText()))
  assert.equal(flags.filter(v=>v.includes('負け')).length,1)
  for(const p of all){
    await click(p,'.tg-finish .link')
    await saved(p)
    await click(p,'.results-open')
    await click(p,'.result-game.tag')
    await click(p,'.result-modes [data-mode=online]')
    await open(p,'.past-game.tag')
    assert.equal(await p.locator('.past-game.tag').count(),1)
    assert.match(await p.locator('.past-game.tag').innerText(),/4人/)
    await shot(p,'tag-history')
  }
  console.log('Four private friend seats, same names, member resume, one loss, personal records PASS')
}

async function hockey(){
  const [a,b]=await Promise.all([device(alice),device(bob,375)])
  await pair(a,b)
  await send(a,'hockey')
  await ready(b,'hockey')
  await click(b,'.decline-invite')
  await open(a,'.game-card.hockey')
  await close(b)
  await send(a,'hockey',true)
  await click(a,'.cancel-room')
  await open(a,'.game-card.hockey')
  await send(a,'hockey',true)
  await ready(b,'hockey')
  await click(b,'.accept-invite')
  await Promise.all([a,b].map(p=>state(p,'standby')))
  assert.equal(await b.locator('.join-form,.room-code,.qr').count(),0)
  await shot(b,'hk-ready')
  await b.reload({waitUntil:'domcontentloaded'})
  await state(b,'standby')
  await handshake(a,b)
  await press(b,'一時停止')
  await state(a,'paused')
  await b.reload({waitUntil:'domcontentloaded'})
  await state(b,'paused')
  await handshake(a,b,true)
  const scores=await finishMatch(a,b)
  for(const p of [a,b])await visible(p,'.hk-save','保存しました')
  await press(a,'ホームに戻る')
  await state(b,'closed')
  await press(b,'ホームに戻る')
  for(const [p,[blue,red]] of [[a,scores[0]],[b,scores[1]]]){
    await open(p,'.game-card.hockey')
    await p.reload({waitUntil:'domcontentloaded'})
    await click(p,'.results-open')
    await click(p,'.result-game.hockey')
    assert.equal(await p.locator('.past-game.hockey').count(),0)
    await click(p,'.result-modes [data-mode=online]')
    await visible(p,'.past-game.hockey','あなた '+blue+' 対 '+red+' 相手')
    await replayHockey(p,[blue,red])
    assert.equal(await p.locator('.past-game.hockey').count(),1)
  }
  console.log('Friend hockey, decline, cancel, join, reload and online results PASS')
}
async function poker(){
  const a=await device(alice,320),b=await device(bob,375)
  const both=fn=>Promise.all([a,b].map(fn))
  const tap=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
  const hands=new Map()
  const hand=async(p,selector)=>p.locator(selector+' .df-face').evaluateAll(list=>list.map(n=>n.getAttribute('aria-label')))
  await pair(a,b)
  await send(a,'poker',true)
  await visible(a,'.friend-wait','5カードドロー')
  await ready(b,'poker')
  await click(b,'.accept-invite')
  await both(async p=>{
    await visible(p,'.pk-bar','フレンド')
    await visible(p,'.pk-bar','5カードドロー')
    assert.match(await p.locator('.pk-bar').innerText(),p===a?/あなたは1番席/:/あなたは2番席/)
    assert.equal(await p.locator('.qr,.room-code').count(),0)
    assert.equal(await p.locator('.pk-hand .df-face').count(),5)
    hands.set(p,await hand(p,'.pk-hand'))
    const names=['1番 '+name,'2番 '+name]
    if(mixedPoker)names.push('3番 CPU 1')
    assert.deepEqual(await p.locator('.pk-seat b').allTextContents(),names)
    assert.equal(await p.getByRole('button',{name:'ヒント',exact:true}).count(),0)
  })
  await b.reload({waitUntil:'domcontentloaded'})
  await open(b,'.pk-hand')
  const controls='.pk-actions [data-action]:enabled'
  for(let i=0;i<18;i++){
    const p=await Promise.any([a,b].map(async p=>{await open(p,controls+',.pk-end');return p}))
    if(await p.locator('.pk-end').count())break
    // Fold when facing any amount, otherwise check or stand pat.
    const old=await p.locator('.pk-table').getAttribute('data-ply')
    await click(p,'[data-action=fold]:enabled,[data-action=check]:enabled,[data-action=draw]:enabled')
    await p.waitForFunction(l=>document.querySelector('main.pk-table')?.dataset.ply!==l,old)
  }
  await both(async p=>{
    await open(p,'.pk-end')
    if(!mixedPoker)assert.equal(await p.locator('.pk-best').count(),0)
    const gain=await p.locator('.pk-standing[data-you=true] strong').getAttribute('data-gain')
    await tap(p,'ホームに戻る')
    await saved(p)
    await p.reload({waitUntil:'domcontentloaded'})
    await open(p,'.player-button.personal')
    await tap(p,'対戦成績')
    await click(p,'.result-game.poker')
    await click(p,'[data-mode=online]')
    await open(p,'.past-game.poker')
    assert.equal(await p.locator('.past-game.poker').count(),1)
    assert.deepEqual(await p.locator('.counters b').allTextContents(),[1,-1,0].map(n=>n===Number(gain)?'1':'0'))
    const record=await p.locator('.past-game.poker .df-history-label').innerText()
    if(mixedPoker)assert.match(record,/CPU.*やさしい/)
    else assert.doesNotMatch(record,/CPU/)
    await visible(p,'.past-game.poker','5カードドロー')
    await tap(p,'再生')
    await open(p,'.pk-replay .pk-mine')
    assert.deepEqual(await hand(p,'.pk-replay .pk-mine'),hands.get(p))
    await tap(p,'最後')
    assert.equal(await p.locator('.pk-replay .pk-standing[data-you=true] strong').getAttribute('data-gain'),gain)
    await p.locator('.pk-replay').getByRole('button',{name:'CPU分析',exact:true}).click()
    await open(p,'.pk-replay .pk-assessment,.pk-replay .pk-empty')
  })
  console.log('Friend poker, private invitation, both seats, reconnect, result sync PASS')
}
async function daifugo(){
  const a=await device(alice,320),b=await device(bob,375)
  const both=fn=>Promise.all([a,b].map(fn))
  const tap=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
  await pair(a,b)
  await send(a,'daifugo',true)
  await ready(b,'daifugo')
  await click(b,'.accept-invite')
  await both(async p=>{
    await visible(p,'.df-bar','フレンド')
    assert.equal(await p.locator('.qr,.room-code').count(),0)
    assert.equal(await p.locator('.df-seat').count(),3)
    assert.deepEqual(await p.locator('.df-seat b').allTextContents(),['1番 '+name,'2番 '+name,'3番 CPU 1'])
    await visible(p,'.df-tag','定番')
    assert.equal(await p.locator('.df-help').count(),0)
  })
  await b.reload({waitUntil:'domcontentloaded'})
  await open(b,'.df-hand')
  // The first human seat depends on who received the diamond three.
  let first
  for(let n=0;n<2;n++){
    const p=await Promise.any((n?[a,b].filter(page=>page!==first):[a,b]).map(async p=>{
      await open(p,'.df-tools button:has-text("投了")')
      return p
    }))
    if(!n)first=p
    await tap(p,'投了')
    await tap(p,'投了する')
    await p.locator('.df-tools button:has-text("投了")').waitFor({state:'detached'})
  }
  await both(async p=>{
    await open(p,'.df-standings')
    await tap(p,'ホームに戻る')
    await saved(p)
    await p.reload({waitUntil:'domcontentloaded'})
    await open(p,'.player-button.personal')
    await tap(p,'対戦成績')
    await click(p,'.result-game.daifugo')
    await click(p,'[data-mode=online]')
    await open(p,'.past-game.daifugo')
    assert.equal(await p.locator('.past-game.daifugo').count(),1)
    assert.deepEqual(await p.locator('.counters b').allTextContents(),['0','1','0'])
    await visible(p,'.past-game.daifugo','定番')
  })
  console.log('Friend daifugo, private invitation, both seats, reconnect, result sync PASS')
}
async function mahjong(){
  const a=await device(alice),b=await device(bob,360)
  await pair(a,b)
  const tap=(p,name)=>p.getByRole('button',{name,exact:true}).first().click()
  await send(a,'mahjong',true)
  await ready(b,'mahjong')
  await click(b,'.accept-invite')
  const both=fn=>Promise.all([a,b].map(fn))
  await both(async p=>{
    await open(p,'.mj-felt')
    await visible(p,'.mj-top','フレンド対戦')
    assert.equal(await p.locator('.qr,.room-code').count(),0)
    assert.equal(await p.locator('.mj-rack .mj-face').count(),p===a?14:13)
  })
  await click(a,'.mj-rack button')
  await tap(a,'この牌を切る')
  await both(p=>open(p,'.mj-river .mj-face'))
  await b.reload({waitUntil:'domcontentloaded'})
  await open(b,'.mj-river .mj-face')
  await tap(b,'投了')
  await tap(b,'投了する')
  await both(async p=>{
    await open(p,'.mj-finish')
    await tap(p,'ホームへ')
    await saved(p)
    assert.equal(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('banbiyori-mj-')).length),0)
    await p.reload({waitUntil:'domcontentloaded'})
    await open(p,'.player-button.personal')
    await tap(p,'対戦成績')
    await click(p,'.result-game.mahjong')
    await click(p,'[data-mode=online]')
    await open(p,'.past-game.mahjong')
    assert.equal(await p.locator('.past-game.mahjong').count(),1)
    assert.deepEqual(await p.locator('.counters b').allTextContents(),p===b?['0','1','0']:['0','0','1'])
    await tap(p,'牌譜を再生')
    await open(p,'.mj-replay')
    await tap(p,'次の手')
    await open(p,'.mj-replay .mj-river .mj-face')
    await tap(p.locator('.mj-book'),'閉じる')
  })
  console.log('Friend mahjong, private invitation, two human seats, CPUs, reconnect, result sync PASS')
}
async function exchange(){
  const a=await device(alice,1366),b=await device(bob,320)
  const [ta,tb]=await pair(a,b)
  await click(a,'.game-card.gomoku')
  await click(a,'.mode.online')
  await open(a,'.room-code b')
  const code=await a.locator('.room-code b').innerText()
  await click(a,'.wait-heading .link')
  const original=()=>visible(a,'.resumes',code)
  await original()
  await send(a,'chess')
  await click(a,'.friend-wait .primary')
  await visible(a,'.friend-news','参加待ち')
  await original()
  await ready(b,'chess')
  await click(b,'.decline-invite')
  await open(b,'.friend-row.friend')
  await close(b)
  await a.locator('.friend-news').waitFor({state:'hidden'})
  await original()
  await send(a,'shogi')
  await click(a,'.friend-wait .cancel-room')
  await original()
  await send(a,'go')
  await click(a,'.friend-wait .primary')
  await visible(a,'.friend-news','参加待ち')
  await shot(a,'sent-banner')
  await click(a,'.friend-news button')
  await open(a,'.friend-wait')
  await click(a,'.friend-wait .primary')
  await original()
  await ready(b,'go')
  await click(b,'.accept-invite')
  await match(b,ta)
  await visible(a,'.friend-news','対戦中')
  await shot(a,'playing-banner')
  await click(a,'.friend-news button')
  await match(a,tb)
  console.log('Decline, cancel, pending and playing banner, original numbered room preserved PASS')
}

async function transfer(){
  const a=await device(alice,820),b=await device(bob)
  const [ta,tb]=await pair(a,b)
  await b.context().close()
  await send(a,'shogi',true)
  const waiting=a.url()
  await a.context().close()

  // The invitee can receive the invitation after being offline on a
  // different device. Changing the signed-in account must hide it.
  const moved=await device(bob,360)
  await visible(moved,'.friend-news',ta)
  await ready(moved,'shogi')
  await moved.context().setExtraHTTPHeaders(headers(alice))
  await click(moved,'.refresh-friends')
  await open(moved,'.player-screen .player-login')
  assert.equal(await moved.locator('.friends-dialog,.my-number,.friend-news').count(),0)
  assert.ok(!(await moved.locator('body').innerText()).includes(ta))
  await moved.context().close()

  // A different player with the same public name cannot open the match.
  const stranger=await device('qa-'+randomUUID(),390)
  await signup(stranger)
  await stranger.goto(waiting,{waitUntil:'domcontentloaded'})
  await open(stranger,'.lobby .notice')
  assert.equal(await stranger.locator('.match-opponent,.friend-wait,.friend-news').count(),0)
  assert.ok(!(await stranger.locator('body').innerText()).includes(tb))
  await stranger.context().close()

  const receiver=await device(bob,360)
  await visible(receiver,'.friend-news',ta)
  await click(receiver,'.friend-news button')
  await click(receiver,'.accept-invite')
  await match(receiver,ta)
  const host=await device(alice,390)
  await visible(host,'.friend-news','対戦中')
  await click(host,'.friend-news button')
  await match(host,tb)
  await click(host,'.cell.enabled[data-idx="56"]')
  await click(host,'.cell.enabled[data-idx="47"]')
  await receiver.getByText('1手',{exact:true}).first().waitFor()
  console.log('Offline delivery, device switch, session change, other player denied, host returns PASS')
}

async function layout(){
  const a=await device(alice),b=await device(bob,320)
  const faults=[]
  const sizes=[[320,568],[355,660],[360,740],[379,830],[390,844],[406,794],[430,900],[476,780],[511,680],[581,780],[670,420],[731,801],[820,410],[946,768],[1050,840],[1081,800],[1366,890]]
  async function measure(p,view){
    for(const [width,height] of sizes){
      await p.setViewportSize({width,height})
      await sleepForPaint(p)
      await p.waitForTimeout(95)
      const result=await p.evaluate(()=>{
        const issues=[]
        const root=document.querySelector('dialog[open]')||document.documentElement
        if(root.scrollWidth>root.clientWidth+1)issues.push('body '+root.scrollWidth+'/'+root.clientWidth)
        for(const el of root.querySelectorAll('.lobby-top,nav,.my-number,.friend-news,.friend-person,.friend-row,.friend-actions,.friend-game,.friend-wait,button:not(.game-card),input,.friend-invitation')){
          const r=el.getBoundingClientRect()
          if(!r.width)continue
          if(r.right>innerWidth+2||r.left<-1)issues.push(el.className+' bounds '+Math.round(r.left)+' to '+Math.round(r.right))
          if(el.scrollWidth>el.clientWidth+2)issues.push(el.className+' too wide '+el.scrollWidth+'/'+el.clientWidth)
        }
        const x=root.querySelector('.lobby-top .brand')?.getBoundingClientRect()
        const nav=root.querySelector('.lobby-top nav')?.getBoundingClientRect()
        if(x&&nav&&x.right>nav.left+1)issues.push('overlap')
        return issues
      })
      if(result.length)faults.push(view+' '+width+' '+result.join(', '))
      if([320,390,1366].includes(width))await shot(p,view+'-'+width)
    }
  }
  await measure(a,'signup')
  await pair(a,b)
  await measure(a,'header')
  await click(a,'.friends-open')
  await open(a,'.friend-row.friend')
  await measure(a,'friends')
  await click(a,'.add-by-number')
  await measure(a,'add')
  await click(a,'.back-friends')
  await click(a,'.choose-game')
  await click(a,'.friend-game.go')
  await a.locator('.sizes').getByText('13路').click()
  await measure(a,'choose')
  await click(a,'.send-invite')
  await open(a,'.friend-wait')
  await measure(a,'wait')
  await visible(b,'.friend-news','囲碁')
  await measure(b,'incoming')
  await ready(b,'go')
  await measure(b,'respond')
  console.log('Layout faults',faults.length,faults.slice(0,10))
  assert.deepEqual(faults,[])
  console.log('Friends, waiting, invite and add layout from 320 to 1366 PASS')
}
try{
  if(process.argv.includes('tag-list'))await tagCandidates()
  else if(process.argv.includes('tag'))await tag()
  else if(process.argv.includes('hockey-rematch'))await hockeyRematch()
  else if(process.argv.includes('hockey-transfer'))await hockeyTransfer()
  else if(process.argv.includes('hockey'))await hockey()
  else if(process.argv.includes('poker'))await poker()
  else if(process.argv.includes('daifugo'))await daifugo()
  else if(process.argv.includes('mahjong'))await mahjong()
  else if(process.argv.includes('layout'))await layout()
  else if(process.argv.includes('exchange'))await exchange()
  else if(process.argv.includes('transfer'))await transfer()
  else await flow()
  assert.deepEqual(errors,[])
  console.log('Friend flow',wk?'WebKit':'Chrome','PASS')
}catch(error){
  for(const p of pages)if(!p.isClosed()){
    console.log('UI',(await p.locator('body').innerText().catch(()=>'-')).slice(-440))
    await p.screenshot({path:'work/ff-failed-'+(wk?'wk-':'')+pages.indexOf(p)+'.png'}).catch(()=>{})
  }
  console.log('Errors',errors.slice(-2))
  throw error
}finally{await browser.close()}
