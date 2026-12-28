import assert from 'node:assert/strict'
import {bounds,browser,button,errors,memberDevice,remote,tap,url} from './mahjong-browser-tools.mjs'
import {lessons} from '../lib/daifugo/lessons.ts'
import {resultPrefix,settingsKey} from '../lib/daifugo/records.ts'

assert.ok(!remote&&url.startsWith('http:'),'ローカル用')
const dialog=p=>p.locator('dialog[open]').last()
const close=p=>tap(dialog(p),'閉じる')
const card=(p,c)=>p.locator('.df-hand [data-card="'+c+'"]')
const play=async(p,c)=>{
  await card(p,c).click()
  await tap(p,'出す')
}
const count=p=>p.locator('.df-hand button').count()
const getRows=async(p,prefix)=>p.evaluate(start=>Object.keys(testBook).filter(k=>k.startsWith(start)),prefix)
// Reproducible seat and hands for only the next local 54-card deal.
async function fixture(p){
  await p.evaluate(()=>{
    const before=crypto.getRandomValues
    crypto.getRandomValues=function(a){
      if(a instanceof Uint32Array&&a.length===54){
        crypto.getRandomValues=before
        return a.map((_,i)=>i===2?0:i)
      }
      return before.call(this,a)
    }
  })
}
async function custom(p){
  await tap(p,'CPUと対戦')
  await tap(dialog(p),'大富豪')
  await p.locator('.df-picker').click()
  const search=dialog(p).getByRole('searchbox')
  await search.fill('5飛ばし')
  await dialog(p).getByRole('switch',{name:'5飛ばし',exact:true}).click()
  await tap(dialog(p),'適用する')
  await close(p)
  await p.waitForFunction(k=>testBook.getItem(k)!==null,settingsKey)
  await p.reload()
  await tap(p,'大富豪')
  await bounds(p,'df-modes')
  assert.match(await dialog(p).innerText(),/カスタム/)
  await p.locator('.cpu-entry').click()
  await fixture(p)
  await tap(p,'はじめる')
  assert.equal(await count(p),14)
}
async function switches(p){
  await tap(p,'ヒント')
  await p.locator('.df-hint').waitFor()
  await tap(p,'設定')
  const setting=dialog(p).getByRole('switch',{name:'ヒント'})
  await setting.click()
  await close(p)
  assert.equal(await button(p,'ヒント').count(),0)
  assert.equal(await p.locator('.df-hint').count(),0)
  assert.equal(await p.locator('.df-hand button[aria-pressed=true]').count(),0,'ヒントOFFで自動選択を解除')
  await tap(p,'設定')
  await setting.click()
  await close(p)
  await card(p,8).click()
  await tap(p,'設定')
  await setting.click()
  await close(p)
  assert.equal(await card(p,8).getAttribute('aria-pressed'),'true')
  await tap(p,'選び直す')
}
async function playChoices(p){
  await play(p,20)
  assert.equal(await count(p),13)
  assert.match(await p.locator('.df-felt').innerText(),/8切り/)
  await play(p,36)
  await p.locator('main[data-stage=ask]').waitFor()
  assert.equal(await button(p,'指定する').isEnabled(),false)
  await bounds(p,'df-queen')
  await tap(p,'K')
  assert.equal(await button(p,'指定する').isEnabled(),true)
  await tap(p,'選び直す')
  assert.equal(await button(p,'指定する').isEnabled(),false)
  await tap(p,'K')
  // Two synchronous clicks must resolve one choice exactly once.
  await button(p,'指定する').evaluate(b=>{b.click();b.click()})
  await p.locator('.df-tag').click()
  assert.equal(await count(p),11)
  assert.equal(await card(p,40).count(),0)
  const ply=await p.locator('main.df-table').getAttribute('data-ply')
  await p.waitForTimeout(920)
  assert.equal(await p.locator('main.df-table').getAttribute('data-ply'),ply)
  await close(p)
  await tap(p,'早送り')
  await p.locator('main[data-stage=play],main[data-stage=ask]').waitFor()
  await tap(p,'投了')
  await tap(dialog(p),'投了する')
  await p.locator('.df-standings').waitFor({timeout:45000})
  assert.equal(await button(p,'次のゲーム').count(),0)
  await tap(p,'対戦成績')
  await p.locator('.past-game.daifugo').waitFor()
  assert.equal(await p.locator('.past-game.daifugo').count(),1)
  await bounds(p,'df-history')
  assert.equal(await dialog(p).locator('.result-game').evaluateAll(b=>new Set(b.map(x=>x.offsetTop)).size),2)
  await p.locator('.past-game.daifugo').scrollIntoViewIfNeeded()
  await bounds(p,'df-log')
  await p.locator('.past-game .df-tag').click()
  assert.ok(!(await dialog(p).innerText()).includes('5飛ばし'))
  await close(p)
  await close(p)
  await tap(p,'ホームに戻る')
  await p.waitForFunction(prefix=>Object.keys(testBook).some(k=>k.startsWith(prefix)),resultPrefix)
  assert.equal((await getRows(p,resultPrefix)).length,1)
}
async function mixedHistory(p){
  // Unknown fields in a valid board record must not change its game.
  await p.evaluate(()=>{
    const id='a'.repeat(32)
    testBook.setItem('banbiyori-result-v1-'+id,JSON.stringify({id,at:Date.now(),kind:'chess',
      mode:'cpu',side:0,winner:0,level:'normal',ply:12,reason:'チェックメイト',place:1,logs:[]}))
  })
  await p.reload()
  await p.locator('.results-open').click()
  await p.locator('.past-game.chess').waitFor({timeout:5000})
  assert.equal(await p.locator('.past-game.daifugo').count(),1)
  for(const name of ['chess','daifugo']){
    await p.locator('.result-game.'+name).click()
    assert.equal(await p.locator('.past-game').count(),1)
    assert.equal(await p.locator('.past-game.'+name).count(),1)
  }
  await close(p)
}
async function give(p){
  await tap(p,'大富豪')
  await p.locator('.cpu-entry').click()
  await fixture(p)
  await tap(p,'はじめる')
  await play(p,16)
  assert.equal(await button(p,'渡す').isEnabled(),false)
  await card(p,4).click()
  await bounds(p,'df-give')
  await tap(p,'渡す')
  await p.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
    origin:location.origin,data:{type:'banbiyori-open-friends'}
  })))
  await p.getByRole('dialog',{name:'フレンドからのお知らせ'}).waitFor()
  const ply=await p.locator('main.df-table').getAttribute('data-ply')
  await p.waitForTimeout(980)
  assert.equal(await p.locator('main.df-table').getAttribute('data-ply'),ply,'フレンドの確認中は端末内のCPUを止める')
  await tap(p,'あとで')
  await p.evaluate(()=>{
    const real=window.fetch
    const delay=Promise.withResolvers()
    window.releaseIdentity=delay.resolve
    window.fetch=async(input,options)=>{
      if(String(input).includes('/api/player')&&!options?.body){
        window.fetch=real
        await delay.promise
      }
      return real(input,options)
    }
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await p.locator('.player-guard').waitFor()
  await p.waitForTimeout(950)
  assert.equal(await p.locator('main.df-table').getAttribute('data-ply'),ply,'ログイン確認中もCPUを止める')
  await p.evaluate(()=>window.releaseIdentity())
  await p.locator('.player-guard').waitFor({state:'detached'})
  assert.equal(await count(p),12)
  assert.equal(await card(p,4).count(),0)
  await p.waitForFunction(n=>document.querySelector('main.df-table')?.dataset.ply!==n,ply)
  await tap(p,'ホーム')
  await tap(dialog(p),'戻る')
}
async function lastRun(p){
  await tap(p,'大富豪')
  await p.locator('.modes.daifugo .mode:not(.online)').click()
  await tap(p,'4人で操作')
  await p.locator('.df-picker').click()
  await tap(dialog(p),'シンプル')
  await dialog(p).getByRole('searchbox').fill('階段上がり禁止')
  await dialog(p).getByRole('switch',{name:'階段上がり禁止'}).click()
  await dialog(p).getByRole('searchbox').fill('2と3をつなぐ')
  await dialog(p).getByRole('switch',{name:'2と3をつなぐ'}).click()
  await tap(dialog(p),'適用する')
  // Deal each suit to a separate seat so a 13-card run is selectable.
  await p.evaluate(()=>{
    const before=crypto.getRandomValues
    crypto.getRandomValues=function(a){
      if(a instanceof Uint32Array&&a.length===52){
        crypto.getRandomValues=before
        return a.map((_,i)=>i)
      }
      return before.call(this,a)
    }
  })
  await tap(p,'はじめる')
  await tap(p,'手札を見る')
  const hand=p.locator('.df-hand button')
  assert.equal(await hand.count(),13)
  for(const b of await hand.all())await b.click()
  await p.getByText(/階段上がり禁止。/).waitFor()
  const variants=p.locator('.df-variants button')
  assert.equal(await variants.count(),13)
  assert.equal(new Set(await variants.allTextContents()).size,13)
  await variants.filter({hasText:'基準 K'}).click()
  assert.match(await p.locator('.df-instructions').innerText(),/基準 K/)
  await bounds(p,'df-foul')
  await tap(p,'出す')
  await tap(p,'手札を見る')
  assert.match(await p.locator('.df-seat[data-done=true]').innerText(),/4位/)
  assert.equal(await p.locator('.df-pile .df-face').count(),13)
  assert.match(await p.locator('.df-center').innerText(),/基準 K/)
  await tap(p,'ホーム')
  await tap(dialog(p),'戻る')
  assert.equal((await getRows(p,resultPrefix)).length,1,'交代プレイは記録しない')
}
async function learn(p){
  await tap(p,'大富豪')
  await tap(dialog(p),'チュートリアル')
  await p.locator('.tutorial-start').click()
  for(const l of lessons){
    await p.locator('.df-answers button').nth(l.answer).click()
    assert.match(await p.locator('.df-correct').innerText(),/正解/)
    await p.locator('.tutorial-next').click()
  }
  await p.locator('.tutorial-play').waitFor()
  await close(p)
  await p.reload()
  await tap(p,'大富豪')
  await tap(dialog(p),'チュートリアル')
  assert.equal(await dialog(p).locator('progress').getAttribute('value'),String(lessons.length))
}
try{
  const p=await memberDevice(360,760)
  await custom(p)
  await switches(p)
  await playChoices(p)
  await mixedHistory(p)
  await give(p)
  await lastRun(p)
  await learn(p)
  assert.deepEqual(errors,[])
  console.log('大富豪・会員ルール、履歴、選択、追加操作、ヒント設定と教材9問 OK')
}finally{await browser.close()}
