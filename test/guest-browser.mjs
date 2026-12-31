import assert from 'node:assert/strict'
import {initial} from '../lib/game.ts'
import {copies,kinds} from '../lib/mahjong/tiles.ts'
import {fixture} from './mahjong-fixture.mjs'
import {browser,device,tap,button,errors,bounds,has,remote,url} from './mahjong-browser-tools.mjs'

const close=p=>p.locator('dialog[open] .modal-head .icon').last().click()
const home=p=>tap(p,'ボードゲーム ホーム')
async function clean(p){
  await p.locator('.lobby').waitFor()
  assert.equal(await p.locator('.resumes button,.personal-best,.player-button.personal').count(),0)
  const keys=await p.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)])
  assert.deepEqual(keys.filter(k=>!/^banbiyori-(?:settings-v1-\w+|audio|hints)$/.test(k)),[])
}
async function start(p,kind){
  await tap(p,kind)
  await p.locator('dialog .cpu-entry').click()
  await tap(p,kind==='麻雀'?'対局を始める':'対戦を始める')
  await p.locator(kind==='麻雀'?'.mj-rack':'.match').waitFor()
}
// Force only the next shuffle, leaving the rest of the game untouched.
async function deal(p,hand,east=false){
  const pile=kinds.flatMap(copies),target=fixture(hand).wall,indices=[]
  for(let i=pile.length-1;i>0;i--){
    const j=pile.indexOf(target[i])
    assert.ok(j>=0&&j<=i)
    indices.push(j)
    ;[pile[i],pile[j]]=[pile[j],pile[i]]
  }
  await tap(p,'麻雀')
  await p.locator('dialog .cpu-entry').click()
  if(east)await tap(p,'東風戦')
  await p.evaluate(indices=>{
    const original=crypto.getRandomValues
    crypto.getRandomValues=function(bytes){
      if(bytes.length!==256)return original.call(this,bytes)
      crypto.getRandomValues=original
      bytes.set(indices)
      return bytes
    }
  },indices)
  await tap(p,'対局を始める')
}
async function resultStudy(p){
  await deal(p,'m12345p45677s789z6')
  await p.locator('.mj-rack button').nth(5).click()
  await tap(p,'この牌を切る')
  await p.locator('.mj-river .mj-face').first().waitFor()
  await tap(p,'投了')
  await tap(p,'投了する')
  const open=async()=>{
    await tap(p,'牌譜と分析')
    await tap(p,'この対局から出題')
    await p.locator('.mj-problem-row').first().waitFor()
  }
  const returnToResult=async()=>{
    await close(p)
    await p.locator('dialog[aria-label="麻雀の牌譜"]').waitFor()
    await close(p)
    await p.locator('dialog[open]').waitFor({state:'detached'})
  }
  await open()
  assert.match(await p.locator('dialog .drill-caption').first().innerText(),/ホーム.*次の対局/)
  await p.locator('.mj-problem-row').first().click()
  await p.locator('.mj-quiz .mj-rack button').last().click()
  await tap(p,'答える')
  await p.locator('.mj-feedback.good').waitFor()
  await returnToResult()
  await open()
  assert.match(await p.locator('.mj-problem-row').first().innerText(),/自力正解/)
  await returnToResult()
  await tap(p,'ホームへ')
  await clean(p)
  await p.locator('.drill-open').click()
  await p.locator('dialog .result-game.mahjong').click()
  await p.locator('.mj-problem-row').first().waitFor()
  assert.match(await p.locator('dialog .drill-caption').first().innerText(),/この画面を閉じる/)
  assert.equal(await p.locator('.mj-problem-row').filter({hasText:/自力正解|あなたの対局/}).count(),0)
  await close(p)
  console.log('guest post-game practice only lives until leaving the result')
}
// An abortive draw in an East game is a round end, not a match end.
async function betweenRounds(p){
  await deal(p,'m19p19s19z1234m2345',true)
  await tap(p,'九種九牌')
  await tap(p,'ホームへ')
  assert.match(await p.locator('dialog').innerText(),/保存されません/)
  await tap(p,'キャンセル')
  await tap(p,'次の局へ')
  await p.locator('.mj-rack').waitFor()
  await home(p)
  await tap(p,'戻る')
  await clean(p)
}
async function restore(p){
  await p.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await clean(p)
  assert.equal(await p.locator('dialog[open],.match,.mj-table').count(),0)
}
// Reading the audience setting is independent of gameplay or rejoining.
function audience(route,host=false){
  assert.equal(route.request().postDataJSON().decision,undefined)
  return route.fulfill({json:{host,phase:'off',started:!host,total:host?0:1,approved:0,answered:false,
    room:'legacy-room',round:1,stamp:'initial'}})
}

// A damaged move list may still arrive with a valid final score.
async function unreadableReplay(){
  const p=await device()
  const room={code:'406827',side:0,paired:true,version:2,expires:Date.now()+60000,
    game:initial('gomoku'),round:1,rematch:[]}
  let ended=false
  await p.route('**/api/room',async route=>{
    const {op}=route.request().postDataJSON()
    if(op==='audience')return audience(route)
    if(op==='resign')ended=true
    await route.fulfill({json:ended?{...room,version:3,finished:{id:'a'.repeat(32),at:Date.now()},
      game:{...room.game,outcome:{winner:1,reason:'投了'}},line:{version:1,steps:[{by:2}]}}:room})
  })
  await p.locator('.join-form input').fill(room.code)
  await tap(p,'参加する')
  await tap(p,'投了')
  await tap(p,'投了する')
  await tap(p,'棋譜再生')
  const warning=await p.locator('.replay-dialog [role=alert]').innerText()
  assert.match(warning,/読み込めません/)
  assert.doesNotMatch(warning,/成績.*(?:残り|保存され)ます/)
  await close(p)
  await home(p)
  await clean(p)
  await p.context().close()
}

async function expiredRoom(click){
  const p=await device()
  const now=Date.now(),requests=[]
  await p.clock.install({time:now})
  await p.route('**/api/room',async route=>{
    const {op}=route.request().postDataJSON()
    requests.push(op)
    if(op==='audience')return audience(route,true)
    await route.fulfill({json:{code:'406827',side:0,paired:false,version:1,expires:now+60000,game:initial('gomoku'),round:1,rematch:[]}})
  })
  await tap(p,'五目並べ')
  await p.locator('.mode.online').click()
  await p.locator('.invitation').waitFor()
  await button(p,'観戦 OFF').waitFor()
  await home(p)
  const resume=p.locator('.resumes button')
  await resume.waitFor()
  if(click){
    // The tab wakes up late. The click comes before the expiry timer.
    await p.clock.setFixedTime(now+61000)
    await resume.click()
  }else await p.clock.fastForward(61000)
  await resume.waitFor({state:'detached',timeout:2500})
  await clean(p)
  assert.equal(new URL(p.url()).searchParams.has('room'),false)
  assert.deepEqual(requests,['create','audience'])
  await p.context().close()
  console.log('expired room hidden without reconnect',click)
}

// A response can arrive after a cached page has discarded the original
// board. It must not write its URL or put the last seat back into memory.
async function lateRoom(op){
  const p=await device(),code='406827',tickets=[]
  const response={code,side:0,paired:true,version:2,expires:Date.now()+60000,game:initial('gomoku'),round:1,rematch:[]}
  const release=Promise.withResolvers()
  await p.route('**/api/room',async route=>{
    const cmd=route.request().postDataJSON()
    if(cmd.op==='audience')return audience(route)
    if(cmd.op==='join')tickets.push(cmd.token)
    if(tickets.length>1)return route.fulfill({status:404,json:{error:'missing',message:'部屋がありません'}})
    if(cmd.op===op)await release.promise
    await route.fulfill({json:response})
  })
  const join=async()=>{
    await p.locator('.join-form input').fill(code)
    await tap(p,'参加する')
  }
  const pending=p.waitForRequest(r=>r.url().endsWith('/api/room')&&r.postDataJSON().op===op)
  await join()
  if(op==='move')await p.locator('.cell.enabled').first().click()
  await pending
  await p.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await p.locator('.lobby .join-form button:enabled').waitFor({state:'attached'})
  if(op==='move'){
    await p.locator('dialog .join-form').waitFor()
    await close(p)
  }
  const reply=p.waitForResponse(r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().op===op)
  release.resolve()
  await (await reply).finished()
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  assert.equal(new URL(p.url()).searchParams.has('room'),false)
  await start(p,'リバーシ')
  await home(p)
  await tap(p,'戻る')
  await clean(p)
  await join()
  await p.getByText('部屋がありません',{exact:true}).first().waitFor()
  assert.equal(tickets.length,2)
  assert.ok(tickets[0]&&tickets[1]&&tickets[0]!==tickets[1])
  await p.context().close()
  console.log('late',op,'ignored after page restoration')
}
try{
  if(!remote&&!has('offline')&&!url.startsWith('file:')){
    await unreadableReplay()
    await expiredRoom(true)
    await expiredRoom(false)
    for(const op of ['join','move'])await lateRoom(op)
  }
  const p=await device()
  const saves=[]
  p.on('request',r=>{if(new URL(r.url()).pathname==='/api/player')saves.push('player')})
  await resultStudy(p)
  for(const game of ['リバーシ','五目並べ','チェス','囲碁','将棋','麻雀']){
    await start(p,game)
    const mj=game==='麻雀'
    if(game==='リバーシ'){
      await p.locator('.cell.enabled').first().click()
      await p.locator('.hint-button:enabled').waitFor()
    }
    await tap(p,'投了')
    await tap(p,'投了する')
    await button(p,'もう一度遊ぶ').waitFor()
    assert.equal(await p.locator(mj?'.mj-finish':'.instant-replay').count(),1,game)
    await tap(p,mj?'牌譜と分析':'棋譜再生')
    await p.locator('dialog[open]').waitFor()
    await close(p)
    if(game==='リバーシ'){
      await p.locator('.review-button').click()
      await p.locator('dialog[open]').waitFor()
      await close(p)
    }
    await tap(p,'もう一度遊ぶ')
    await button(p,'投了').waitFor()
    assert.equal(await p.locator('.instant-replay,.review-button,.mj-finish').count(),0)
    await home(p)
    const leave=p.locator('dialog[open]')
    assert.match(await leave.innerText(),/保存されません/)
    await tap(p,'キャンセル')
    await home(p)
    await tap(p,'戻る')
    await clean(p)
    console.log(game,'guest replay and rematch OK')
  }
  await betweenRounds(p)
  await tap(p,'対戦成績')
  assert.match(await p.locator('dialog').innerText(),/ゲスト.*保存/)
  assert.equal(await p.locator('.play-record,.record-view').count(),0)
  if(url.startsWith('file:'))assert.equal(await button(p,'ログイン').count(),0)
  await bounds(p,'guest-account')
  await close(p)
  await p.locator('.tutorial-open').click()
  await p.locator('[data-course=mahjong]').click()
  await p.locator('.tutorial-start').click()
  for(const choice of await p.locator('.mj-answers button').all()){
    await choice.click()
    if(await p.locator('.mj-answers .good').count())break
  }
  await p.locator('.tutorial-next:enabled').waitFor()
  await close(p)
  await p.locator('.tutorial-open').click()
  assert.equal(await p.locator('[data-course=mahjong] progress').getAttribute('value'),'0')
  await close(p)
  await p.locator('.daily-open').click()
  await p.locator('[data-goal="5"]').click()
  await p.locator('[data-goal="5"][aria-pressed=true]').waitFor()
  await close(p)
  await clean(p)
  await p.locator('.daily-open').click()
  await p.locator('[data-goal="3"][aria-pressed=true]').waitFor()
  await restore(p)
  await start(p,'麻雀')
  await restore(p)
  await start(p,'囲碁')
  await restore(p)
  if(!has('offline')&&!url.startsWith('file:')){
    await start(p,'五目並べ')
    await p.goto('about:blank')
    await p.goBack({waitUntil:'commit'})
    await clean(p)
  }
  assert.deepEqual(saves,[])
  assert.deepEqual(errors,[])
  console.log('guest records, study and page restoration OK')
}finally{await browser.close()}
