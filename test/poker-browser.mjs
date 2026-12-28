import assert from 'node:assert/strict'
import {browser,device,memberDevice,button,tap,bounds,errors,has,remote,url,wk} from './mahjong-browser-tools.mjs'
import {lessons} from '../lib/poker/lessons.ts'

const modal=p=>p.locator('dialog[open]').last()
const table=p=>p.locator('main.pk-table')
const close=p=>tap(modal(p),'閉じる')
const countCards=p=>table(p).locator('.pk-hand .df-face').count()
const action=(p,id)=>table(p).locator('[data-action="'+id+'"]')
const stage=async(p,...choices)=>{
  await p.waitForFunction(a=>a.includes(document.querySelector('main.pk-table')?.dataset.stage),choices,{timeout:20000})
  return table(p).getAttribute('data-stage')
}
const open=async(p,mode)=>{
  await tap(p,'ポーカー')
  await modal(p).getByRole('button',{name:mode}).first().click({timeout:5000})
}
const back=async p=>{
  await tap(p,'ボードゲーム ホーム')
  if(await p.locator('dialog[open]').count())await tap(modal(p),'戻る')
  await p.locator('.lobby').waitFor()
}
const play=async p=>{
  const button=table(p).locator('[data-action="check"],[data-action="call"]')
  await button.first().click()
  if(await p.getByRole('dialog',{name:'オールインしますか？'}).count())await tap(modal(p),'全額を出す')
}
const setup=async(p,mode,variant,seats)=>{
  await open(p,mode)
  await tap(modal(p),variant)
  await tap(modal(p),seats+'人')
}
async function reapply(p){
  await setup(p,/CPUと対戦/,'5カードドロー',2)
  // Local fixture. Dealer zero receives a royal flush and has the first action.
  const source=Array.from({length:52},(_,i)=>i)
  const top=[0,28,1,32,2,36,3,40,4,44]
  const deck=top.concat(source.filter(c=>!top.includes(c)))
  const picks=[0]
  for(let i=51;i>0;i--){
    const j=source.indexOf(deck[i])
    picks.push(j)
    ;[source[i],source[j]]=[source[j],source[i]]
  }
  await p.evaluate(picks=>{
    const next=crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues=bytes=>{
      if(bytes instanceof Uint32Array&&bytes.length===1&&picks.length){
        bytes[0]=picks.shift()
        return bytes
      }
      return next(bytes)
    }
  },picks)
  try{
    await tap(p,'対戦を始める')
    await stage(p,'bet')
  }finally{await p.evaluate(()=>{delete crypto.getRandomValues})}
  assert.match(await p.locator('.pk-label').innerText(),/ロイヤル/)
  await tap(p,'ヒント')
  const advice=await p.locator('.pk-advice strong').innerText()
  const target=Number(advice.match(/合計(\d+)点/)[1])
  const amount=p.getByRole('textbox',{name:'ベットの合計'})
  await tap(p,'おすすめ額を入力')
  assert.equal(await amount.inputValue(),String(target))
  await tap(p,'全額')
  assert.equal(await amount.inputValue(),'1000')
  await tap(p,'おすすめ額を入力')
  assert.equal(await amount.inputValue(),String(target))
  assert.equal(await p.locator('.pk-size-header strong').innerText(),'追加 ＋'+(target-10)+'点')
  await action(p,'confirm').click()
  await tap(p,'履歴')
  assert.ok((await modal(p).innerText()).includes('レイズ '+target+'点'))
  await close(p)
  await back(p)
}

async function solo(p,member){
  await setup(p,/CPUと対戦/,'5カードドロー',2)
  await modal(p).getByRole('button',{name:/やさしい/}).click()
  await bounds(p,'pk-setup')
  await tap(p,'対戦を始める')
  await stage(p,'bet')
  assert.equal(await countCards(p),5)
  await tap(table(p),'役一覧')
  const roles=modal(p).locator('.pk-example')
  assert.equal(await roles.count(),10)
  // A reference entry must stay distinct from a clickable sample question.
  assert.equal(await roles.first().evaluate(el=>getComputedStyle(el).borderRightWidth),'0px')
  assert.equal(await modal(p).locator('.df-face').count(),50)
  await bounds(p,'pk-roles')
  await close(p)
  await tap(table(p),'ヒント')
  assert.match(await table(p).locator('.pk-advice').innerText(),/試算/)
  await tap(p,'設定')
  await modal(p).getByRole('switch',{name:/ヒント/}).click()
  await close(p)
  assert.equal(await button(p,'ヒント').count(),0)
  assert.equal(await table(p).locator('.pk-advice').count(),0)
  await tap(p,'設定')
  await modal(p).getByRole('switch',{name:/ヒント/}).click()
  await close(p)
  await tap(p,'早送り')
  for(let n=0;n<20;n++){
    const now=await stage(p,'bet','draw','end')
    if(now==='end')break
    if(now==='draw'){
      const card=p.locator('.pk-hand button').first()
      await card.click()
      assert.equal(await card.getAttribute('aria-pressed'),'true')
      await card.click()
      await tap(p,'ヒント')
      await table(p).locator('.pk-advice').waitFor()
      await card.click()
      await bounds(p,'pk-draw')
      await tap(p,'1枚交換する')
    }else await play(p)
  }
  await stage(p,'end')
  assert.equal(await p.locator('.pk-standing').count(),2)
  assert.ok(await p.locator('.pk-pot-row').count())
  assert.match(await table(p).innerText(),/取り分|精算/)
  await bounds(p,'pk-finish')
  if(member){
    await p.waitForFunction(()=>Object.keys(testBook).some(k=>k.startsWith('banbiyori-poker-v1-result-')))
    await tap(table(p),'対戦成績')
    assert.equal(await p.locator('.past-game.poker').count(),1)
    assert.match(await p.locator('.past-game.poker').innerText(),/5カードドロー/)
    await bounds(p,'pk-record')
    const old=await table(p).getAttribute('data-ply')
    await tap(p.locator('.past-game.poker'),'再生')
    await p.locator('dialog.pk-replay').waitFor()
    assert.equal(await p.locator('.pk-replay .pk-mine .df-face').count(),5)
    await tap(modal(p),'最後')
    assert.equal(await modal(p).locator('.pk-standing').count(),2)
    await close(p)
    assert.equal(await table(p).getAttribute('data-ply'),old)
    await close(p)
  }
  await tap(table(p),'次のハンド')
  await p.locator('main.pk-table[data-round="2"]').waitFor()
  await back(p)
}
async function passAndPlay(p){
  await setup(p,/1台で遊ぶ/,'テキサスホールデム',6)
  await tap(p,'6人で操作')
  await tap(p,'対戦を始める')
  await stage(p,'curtain')
  assert.equal(await countCards(p),0)
  await tap(p,'手札を見る')
  await stage(p,'bet')
  assert.equal(await countCards(p),2)
  assert.equal(await button(p,'ヒント').count(),0)
  const names=await p.locator('.pk-seat b').evaluateAll(items=>items.map(b=>b.innerText))
  assert.equal(names.length,6)
  for(let i=0;i<names.length;i++)assert.ok(names[i].startsWith((i+1)+'番'),names[i])
  await bounds(p,'pk-six')
  await action(p,'raise').click()
  const input=p.getByLabel('ベットの合計', {exact:true})
  await input.fill('21')
  assert.ok(await action(p,'confirm').isDisabled())
  await input.fill('60')
  await bounds(p,'pk-bet')
  await action(p,'confirm').click()
  for(let i=0;i<5;i++){
    await stage(p,'curtain')
    assert.equal(await table(p).locator('.df-face').count(),0)
    await tap(p,'手札を見る')
    await play(p)
  }
  await stage(p,'curtain')
  await tap(p,'手札を見る')
  assert.equal(await p.locator('.pk-board .df-face').count(),3)
  await bounds(p,'pk-flop')
  await action(p,'raise').click()
  await tap(p,'全額')
  await action(p,'confirm').click()
  await tap(modal(p),'キャンセル')
  await action(p,'confirm').click()
  await tap(modal(p),'全額を出す')
  for(let i=0;i<5;i++){
    await stage(p,'curtain')
    await tap(p,'手札を見る')
    if(i===0)await play(p)
    else await action(p,'fold').click()
  }
  await stage(p,'end')
  assert.equal(await p.locator('.pk-standing').count(),6)
  assert.equal(await p.locator('.pk-best').count(),2)
  await bounds(p,'pk-pots')
  await tap(p,'次のハンド')
  await stage(p,'curtain')
  await back(p)
}

async function learn(p,full){
  await open(p,/チュートリアル/)
  await modal(p).locator('.tutorial-start').click()
  for(let i=0;i<(full?lessons.length:1);i++){
    const lesson=lessons[i],box=modal(p).locator('.pk-lesson')
    await tap(box,lesson.answers[lesson.answer])
    assert.match(await box.innerText(),/正解/)
    if(!i)await bounds(p,'pk-lesson')
    if(full)await tap(modal(p),i===lessons.length-1?'まとめへ':'次へ')
  }
  if(full)await modal(p).locator('.tutorial-summary').waitFor()
  await close(p)
  await setup(p,/解説付き練習/,'テキサスホールデム',2)
  await modal(p).getByRole('button',{name:/やさしい/}).click()
  await tap(p,'練習を始める')
  for(let i=0;i<2;i++){
    if(await stage(p,'bet','note')==='bet')await play(p)
    await stage(p,'note')
    const comment=p.locator('.pk-comment')
    assert.ok((await comment.innerText()).length>18)
    if(await comment.locator('.df-face').count())assert.match(await comment.innerText(),/あなたの手札/)
    await bounds(p,'pk-coach')
    await tap(p,'次の手へ')
  }
  await back(p)
}
async function cpuClock(p){
  await setup(p,/CPUと対戦/,'テキサスホールデム',2)
  await modal(p).getByRole('button',{name:/やさしい/}).click()
  await tap(p,'対戦を始める')
  await stage(p,'bet')
  await action(p,'raise').click()
  const at=Date.now()
  await p.clock.install({time:at})
  await p.clock.pauseAt(at+60000)
  await action(p,'confirm').evaluate(b=>b.click())
  assert.equal(await table(p).getAttribute('data-stage'),'wait')
  const ply=async()=>Number(await table(p).getAttribute('data-ply'))
  const old=await ply()
  for(const value of ['off','on','off']){
    await p.clock.runFor(260)
    await p.evaluate(value=>{
      const key='banbiyori-audio'
      localStorage.setItem(key,value)
      window.dispatchEvent(new StorageEvent('storage',{storageArea:localStorage,key,newValue:value}))
    },value)
  }
  await p.clock.runFor(119)
  assert.equal(await ply(),old)
  await p.clock.runFor(1)
  // React may commit on a later event-loop turn. Keep the game clock
  // frozen at 900 ms until the DOM reflects this one decision.
  await p.locator('main.pk-table[data-ply="'+(old+1)+'"]').waitFor({state:'attached',timeout:2500})
  assert.equal(await ply(),old+1)
  assert.equal(await p.evaluate(()=>Date.now()),at+60900)
  await p.clock.resume()
  await back(p)
}

async function interruption(p){
  await setup(p,/CPUと対戦/,'テキサスホールデム',2)
  await modal(p).getByRole('button',{name:/やさしい/}).click()
  await tap(p,'対戦を始める')
  await stage(p,'bet')
  // Force the next decision to be a CPU action.
  await action(p,'raise').click()
  await action(p,'confirm').click()
  await stage(p,'wait')
  await p.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
    origin:location.origin,data:{type:'banbiyori-open-friends'}
  })))
  await p.getByRole('dialog',{name:'フレンドからのお知らせ'}).waitFor()
  const ply=await table(p).getAttribute('data-ply')
  await p.waitForTimeout(1100)
  assert.equal(await table(p).getAttribute('data-ply'),ply)
  await tap(p,'あとで')
  await p.evaluate(()=>{
    const real=window.fetch
    const delay=new Promise(resolve=>{window.releaseIdentity=resolve})
    window.fetch=async(input,options)=>{
      if(String(input).includes('/api/player')&&!options?.body){
        window.fetch=real
        await delay
      }
      return real(input,options)
    }
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await p.locator('.player-guard').waitFor()
  await p.waitForTimeout(1100)
  assert.equal(await table(p).getAttribute('data-ply'),ply)
  await p.evaluate(()=>window.releaseIdentity())
  await p.waitForFunction(l=>document.querySelector('.pk-table')?.dataset.ply!==l,ply)
  await back(p)
}

try{
  const full=!has('quick')&&!has('offline')&&!remote&&!url.startsWith('file:')
  const p=await device(has('wide')?1366:has('narrow')?320:390,has('wide')?880:has('narrow')?650:844)
  await bounds(p,'pk-home')
  if(full)await cpuClock(p)
  if(full)await reapply(p)
  await solo(p,false)
  await passAndPlay(p)
  await learn(p,full)
  assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('poker'))),[])
  if(full){
    const member=await memberDevice(360,760)
    await solo(member,true)
    await interruption(member)
  }
  assert.deepEqual(errors,[])
  console.log('ポーカー・ドロー、ホールデム、オールイン、交代、練習、教材、成績 OK',wk?'WebKit':'Chrome')
}finally{await browser.close()}
