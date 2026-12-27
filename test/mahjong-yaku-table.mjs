import assert from 'node:assert/strict'
import {browser,button,device,bounds,errors,tap,leave,wk,remote,has,url} from './mahjong-browser-tools.mjs'
import {firstStart} from '../lib/mahjong/model.ts'
import {view} from '../lib/mahjong/view.ts'
import {newMatch,nextRound,step} from '../lib/mahjong/match.ts'
import {begin,pack} from '../lib/mahjong/session.ts'
import {storageKey} from '../lib/mahjong/validation.ts'
import {tiles,wall} from '../lib/mahjong/tiles.ts'

const faces=l=>l.locator('.mj-face').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))
const back=p=>p.evaluate(()=>window.banbiyoriBack())
const top=p=>p.locator('.mj-top')
const detail=p=>p.locator('.yk-detail')
const guide=p=>p.locator('.yk-index')
async function lookup(p){
  await tap(top(p),'役一覧')
  await guide(p).waitFor()
  await guide(p).locator('.yk-card').first().click()
  await detail(p).waitFor()
}
function fixture(hand,afterKan){
  const pile=wall().sort()
  const held=tiles(hand)
  assert.equal(held.length,14)
  for(const t of [...held,...(afterKan?[afterKan]:[])]){
    assert.ok(pile.includes(t))
    pile.splice(pile.indexOf(t),1)
  }
  const ordered=[...held.slice(0,13),...pile.slice(0,39),held[13],...pile.slice(39)]
  if(afterKan)ordered.push(afterKan)
  return firstStart(ordered)
}
async function restoreFixture(p,mode,hand,afterKan){
  const session=begin({mode,level:'normal',seat:0,people:1},newMatch('single',fixture(hand,afterKan)))
  await p.evaluate(([key,state])=>localStorage.setItem(key,JSON.stringify(state)),[storageKey(mode),pack(session)])
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.resumes button').filter({hasText:/麻雀/}).first().click()
  await p.locator('.mj-rack').waitFor()
}

// Keep the winning hand stable while another guest votes, then replace it
// with the next hand when the last vote is accepted.
async function resultVote(){
  const p=await device(390,844)
  const won=step(newMatch('east',fixture('m234p567s789m33z777')),0,'tsumo')
  const next=nextRound(won)
  let version=1
  await p.route('**/api/room',route=>route.fulfill({json:{
    table:'1'.repeat(32),game:{kind:'mahjong'},round:1,code:'123456',version,expires:Date.now()+60000,
    format:'east',people:2,level:'normal',seat:0,names:['あなた','ゲスト','CPU 1','CPU 2'],
    paired:true,tick:false,votes:version===2?[1]:[],view:view(version===3?next.round:won.round,0)
  }}))
  await tap(p,'麻雀')
  await p.locator('dialog .mode.online').click()
  await tap(p,'部屋をつくる')
  await p.locator('.mj-yaku button').filter({hasText:'天和'}).click()
  await detail(p).waitFor()
  version=2
  // The next poll acknowledges that this client accepted revision 2.
  await p.waitForRequest(r=>r.url().endsWith('/api/room')&&r.postDataJSON()?.version===2)
  assert.equal(await detail(p).count(),1,'another vote keeps the result article open')
  version=3
  await p.locator('.mj-rack').waitFor()
  assert.equal(await detail(p).count(),0)
  await p.context().close()
}

// A handoff in another tab invalidates an already open guide even if
// this tab makes no further moves. Unrelated keys leave this game intact.
async function sharedTabs(){
  const p=await device()
  await tap(p,'麻雀')
  await p.locator('dialog .mj-shared').click()
  await tap(p,'4人')
  await tap(p,'対局を始める')
  await tap(p,'手牌を見る')
  await lookup(p)
  const hand=p.locator('.yk-hand')
  assert.equal((await faces(hand)).length,14)
  const q=await p.context().newPage()
  if(has('shell'))await q.route(url,r=>r.fulfill({path:'public/offline.html',contentType:'text/html;charset=utf-8'}))
  await q.goto(url,{waitUntil:'domcontentloaded'})
  await q.locator('.resumes button').filter({hasText:'麻雀'}).first().click()
  await tap(q,'手牌を見る')
  assert.deepEqual(await faces(q.locator('.mj-rack')),await faces(hand))
  const key=storageKey('shared')
  await p.evaluate(()=>{
    window.observed=[]
    window.addEventListener('storage',e=>window.observed.push(e.key))
  })
  await q.evaluate(()=>localStorage.setItem('unrelated','1'))
  await p.waitForFunction(()=>window.observed.includes('unrelated'))
  assert.equal((await faces(hand)).length,14)
  await q.locator('.mj-rack button').first().click()
  await tap(q,'この牌を切る')
  await q.locator('.mj-curtain').waitFor()
  await p.waitForFunction(key=>window.observed.includes(key),key)
  await hand.waitFor({state:'detached',timeout:3000})
  assert.equal(await p.locator('.mj-rack').count(),0)
  await detail(p).getByText(/別の画面で/).waitFor()
  await tap(detail(p),'対局へ戻る')
  await lookup(p)
  assert.equal(await hand.count(),0)
  await tap(detail(p),'対局へ戻る')
  await tap(p,'ホームで確認')
  await p.locator('.lobby').waitFor()
  // If storage events were missed while suspended, check again on return.
  await tap(q,'手牌を見る')
  await lookup(q)
  await q.locator('.yk-hand').waitFor()
  await q.evaluate(key=>{
    localStorage.removeItem(key)
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  },key)
  await q.locator('.yk-hand').waitFor({state:'detached'})
  assert.equal(await q.locator('.mj-rack').count(),0)
  await p.context().close()
}

async function protectDiscard(width,height,touch){
  const p=await device(width,height)
  await tap(p,'麻雀')
  await p.locator('dialog .cpu-entry').click()
  await tap(p,'対局を始める')
  const tile=p.locator('.mj-rack button').first()
  await tile.click()
  const discard=button(p,'この牌を切る')
  await discard.scrollIntoViewIfNeeded()
  await tap(top(p),'役一覧')
  await p.getByRole('searchbox').fill('いっつー')
  await p.locator('.yk-card').first().waitFor()
  const box=await discard.boundingBox(),dialog=await guide(p).boundingBox()
  const x=box.x+box.width/2,y=box.y+box.height/2
  assert.ok(y>dialog.y+dialog.height&&y<height,'discard lies under the backdrop')
  if(touch){
    await p.touchscreen.tap(x,y)
    await p.waitForTimeout(80)
    await p.touchscreen.tap(x,y)
  }else await p.mouse.dblclick(x,y,{delay:50})
  await guide(p).waitFor({state:'detached'})
  assert.equal(await p.locator('.mj-river .mj-face').count(),0,'closing the guide must not play the selected tile')
  assert.equal(await tile.getAttribute('aria-pressed'),'true')
  await p.waitForTimeout(460)
  await discard.click()
  await p.locator('.mj-river .mj-face').first().waitFor()
  await p.context().close()
}

try{
  if(!has('quick')&&!remote){
    if(!has('offline')&&!url.startsWith('file:')){
      await sharedTabs()
      await resultVote()
    }
    await protectDiscard(1280,800,false)
    await protectDiscard(390,844,true)
  }
  const p=await device(390,844)
  await tap(p,'麻雀')
  await bounds(p,'yaku-pick')
  await p.locator('dialog .cpu-entry').click()
  await tap(p,'対局を始める')
  const rack=p.locator('.mj-rack')
  const selected=rack.locator('button').nth(2)
  await selected.click()
  const hand=await faces(rack)
  assert.equal(hand.length,14)
  await bounds(p,'yaku-table')
  await lookup(p)
  assert.deepEqual(await faces(p.locator('.yk-hand')),hand)
  await bounds(p,'yaku-compare')
  const rows=await p.locator('.yk-hand .mj-face').evaluateAll(els=>els.map(e=>Math.round(e.getBoundingClientRect().top)))
  assert.deepEqual(rows,rows.map((_,i)=>rows[i<7?0:7]))
  assert.notEqual(rows[0],rows[7])
  assert.ok(await p.locator('.yk-hand').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight))
  await back(p)
  await guide(p).waitFor()
  await p.keyboard.press('Escape')
  await guide(p).waitFor({state:'detached'})
  assert.equal(await selected.getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('.mj-river .mj-face').count(),0)
  // Closing by pointer or key must not confirm the previously selected discard.
  await lookup(p)
  await tap(detail(p),'対局へ戻る')
  await button(p,'この牌を切る').dispatchEvent('keydown',{key:'Enter',repeat:true})
  assert.deepEqual(await faces(rack),hand)
  assert.equal(await selected.getAttribute('aria-pressed'),'true')
  assert.equal(await p.locator('.mj-river .mj-face').count(),0)
  // Reopen during a response window before a CPU timer can run.
  await button(p,'この牌を切る').evaluate(b=>{
    b.click()
    return new Promise(resolve=>setTimeout(()=>{document.querySelector('.mj-top .yk-open').click();resolve()},0))
  })
  await guide(p).waitFor()
  const saved=()=>p.evaluate(k=>localStorage.getItem(k),storageKey('cpu'))
  const before=await saved()
  assert.equal(JSON.parse(before).logs[0].steps.length,1)
  await p.waitForTimeout(800)
  assert.equal(await saved(),before)
  await tap(guide(p),'閉じる')
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).logs[0].steps.length>1,storageKey('cpu'),{timeout:18000})

  await leave(p)
  await tap(p,'麻雀')
  await p.locator('dialog .coach-entry').click()
  await tap(p,'対局を始める')
  await rack.locator('button').first().click()
  await tap(p,'この牌を切る')
  await tap(p,'打つ前へ')
  const previous=await faces(rack)
  await lookup(p)
  assert.equal(await p.locator('.yk-hand').count(),0)
  await tap(detail(p),'対局へ戻る')
  assert.deepEqual(await faces(rack),previous)
  await tap(p,'打った後へ')
  await lookup(p)
  assert.equal(await p.locator('.yk-hand').count(),0)
  await tap(detail(p),'対局へ戻る')
  await leave(p)

  await tap(p,'麻雀')
  await p.locator('dialog .mj-shared').click()
  await tap(p,'4人')
  await tap(p,'対局を始める')
  for(let i=0;i<2;i++){
    await p.locator('.mj-curtain').waitFor()
    await lookup(p)
    assert.equal(await p.locator('.yk-hand,.mj-rack').count(),0)
    await tap(detail(p),'対局へ戻る')
    await tap(p,'手牌を見る')
    await lookup(p)
    assert.deepEqual(await faces(p.locator('.yk-hand')),await faces(rack))
    await tap(detail(p),'対局へ戻る')
    if(i===0){
      await rack.locator('button').first().click()
      await tap(p,'この牌を切る')
    }
  }
  if(!has('quick')&&!remote){
    const q=await device(320,710)
    await restoreFixture(q,'practice','m2222p456s789m33z45','s1')
    await bounds(q,'yaku-small')
    await q.locator('.mj-actions button').filter({hasText:'暗槓'}).first().click()
    await q.locator('.mj-rack .mj-face').nth(10).waitFor()
    await lookup(q)
    assert.equal((await faces(q.locator('.yk-hand'))).length,15)
    assert.deepEqual(await faces(q.locator('.yk-hand .mj-melds')),Array(4).fill('二萬'))
    await bounds(q,'yaku-compare-small')
    await tap(detail(q),'対局へ戻る')
    await leave(q)
    await restoreFixture(q,'cpu','m234p567s789m33z777')
    await q.locator('[data-mj-action=tsumo]').click()
    await q.locator('.mj-tally').waitFor()
    await q.locator('.mj-yaku button').filter({hasText:'天和'}).first().click()
    assert.match(await detail(q).innerText(),/最初の配牌/)
    assert.equal(await q.locator('.yk-hand').count(),0)
    await back(q)
    await q.locator('.mj-tally').waitFor()
  }
  assert.deepEqual(errors,[])
  console.log('OK',wk?'WebKit':'Chrome','牌の保持・CPUの一時停止・解説・受け渡し・結果')
}finally{await browser.close()}
