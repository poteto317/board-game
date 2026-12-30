import assert from 'node:assert/strict'
import {device,errors,has,bounds,tap,button,leave,browser,url} from './mahjong-browser-tools.mjs'

const settings=p=>tap(p,'設定')
const option=(p,name='ヒント')=>p.getByRole('switch',{name,exact:true})
const close=p=>p.locator('dialog[open] .modal-head .icon').last().click()
const hidden=async(p,selector)=>{
  await p.locator(selector).first().waitFor({state:'detached'})
  assert.equal(await p.locator(selector).count(),0)
}
const none=p=>hidden(p,'.hint-button,.hint-card,.mj-advice,.is-hint,.review-marks,.board-spots')
async function begin(p,name){
  await tap(p,name)
  await p.locator('dialog .cpu-entry').click()
  await tap(p,name==='麻雀'?'対局を始める':'対戦を始める')
  await p.locator(name==='麻雀'?'.mj-rack':'.match').waitFor()
}
async function toggle(p,on){
  await settings(p)
  const sw=option(p)
  assert.equal(await sw.getAttribute('aria-checked'),String(!on))
  await sw.click()
  assert.equal(await sw.getAttribute('aria-checked'),String(on))
  await close(p)
}
async function settingsFlow(p){
  await settings(p)
  const hint=option(p),sound=option(p,'効果音')
  for(const [sw,text] of [[hint,'対局や練習、教材のヒントボタンを表示'],[sound,'石や駒を動かすときに音を鳴らす']]){
    assert.equal(await sw.getAttribute('aria-checked'),'true')
    const description=await sw.evaluate(el=>document.getElementById(el.getAttribute('aria-describedby'))?.textContent)
    assert.equal(description,text)
  }
  await bounds(p,'settings')
  await hint.focus()
  await p.keyboard.press('Space')
  await sound.click()
  for(const sw of [hint,sound])assert.equal(await sw.getAttribute('aria-checked'),'false')
  await bounds(p,'settings-off')
  await p.keyboard.press('Escape')
  await hidden(p,'dialog[open]')
  if(!has('offline')||url.startsWith('file:')){
    await p.reload({waitUntil:'domcontentloaded'})
    await p.locator('.lobby').waitFor()
  }
  await settings(p)
  for(const sw of [hint,sound])assert.equal(await sw.getAttribute('aria-checked'),'false')
  await sound.click()
  assert.equal(await hint.getAttribute('aria-checked'),'false')
  assert.equal(await p.evaluate(()=>banbiyoriBack()),true)
  await hidden(p,'dialog[open]')
  assert.equal(await p.evaluate(()=>localStorage.getItem('banbiyori-audio')),'on')
}
async function boards(p){
  for(const name of ['リバーシ','チェス','五目並べ','囲碁','将棋','麻雀']){
    await begin(p,name)
    await none(p)
    assert.equal(await button(p,'ヒント').count(),0)
    const mj=name==='麻雀'
    await toggle(p,true)
    await tap(p,'ヒント')
    await p.locator(mj?'.mj-advice':'.hint-card .hint-reason').first().waitFor()
    await toggle(p,false)
    await none(p)
    if(mj){
      await tap(p,'手牌ガイド')
      await p.locator('dialog.hg-panel').waitFor()
      await tap(p,'卓で印をつける')
      await p.locator('.mj-rack .hg-mark').first().waitFor()
      await toggle(p,true)
      await hidden(p,'.mj-advice,.is-hint')
      await toggle(p,false)
      await p.locator('.mj-rack .hg-mark').first().waitFor()
      await bounds(p,'settings-mj')
    }
    await leave(p)
    console.log(name,'OFF → ON → advice → OFF')
  }
  await tap(p,'リバーシ')
  await p.locator('.coach-entry').click()
  await p.locator('.start-coach').click()
  await p.locator('.cell.enabled').first().click()
  await p.locator('.coach-card[data-actor=human]').waitFor()
  await p.locator('.coach-next').click()
  await p.locator('.coach-card[data-actor=cpu] .coach-why').waitFor()
  await hidden(p,'.hint-button')
  await leave(p)
  console.log('coach OK')
}
async function study(p,enable){
  await p.locator('.tutorial-open').click()
  await p.locator('[data-course=chess]').click()
  await p.locator('[data-lesson=mate]').click()
  await enable(true)
  await tap(p,'ヒント')
  await p.locator('.tutorial-board [data-idx="21"]').click() // White king instead of queen.
  await p.getByText(/印の付いた駒を選んでみよう/).waitFor()
  await enable(false)
  await hidden(p,'.tutorial-hint,.tutorial-source,.tutorial-target')
  assert.equal(await p.locator('.tutorial-selected').count(),1)
  assert.doesNotMatch(await p.locator('.tutorial-answer').innerText(),/印の付いた駒/)
  await enable(true)
  await button(p,'ヒント').waitFor()
  assert.doesNotMatch(await p.locator('.tutorial-answer').innerText(),/印の付いた駒/)
  await enable(false)
  await close(p)
  console.log('tutorial selection cue clears with the hint')
  for(const mj of [false,true]){
    await p.locator('.tutorial-open').click()
    await p.locator('[data-course='+(mj?'mahjong':'gomoku')+']').click()
    await p.locator(mj?'.tutorial-start':'[data-lesson=win]').click()
    await p.locator(mj?'.mj-answers':'.tutorial-board').waitFor()
    assert.equal(await button(p,'ヒント').count(),0)
    await enable(true)
    await tap(p,'ヒント')
    const mark=mj?'.mj-answers .clue':'.tutorial-target'
    await p.locator(mark).first().waitFor()
    await enable(false)
    await hidden(p,mark)
    await enable(true)
    await button(p,'ヒント').waitFor()
    await hidden(p,mark)
    await enable(false)
    await close(p)
    console.log('tutorial',mj,'OK')
  }
  await p.locator('.drill-open').click()
  await p.locator('.drill-sample').click()
  await p.locator('.drill-reveal').waitFor()
  await hidden(p,'.drill-hint')
  await enable(true)
  await p.locator('.drill-hint').click()
  await p.locator('.drill-clue').waitFor()
  await enable(false)
  await hidden(p,'.drill-hint,.drill-clue')
  await p.locator('.drill-reveal').click()
  await p.locator('.drill-explain').waitFor()
  await close(p)
  await close(p)
  console.log('drill hint and reveal OK')
  await p.locator('.daily-open').click()
  await p.locator('dialog .result-game.mahjong').click()
  await p.locator('.mj-problem-row').first().click()
  await p.locator('.mj-quiz').waitFor()
  assert.equal(await button(p,'ヒント').count(),0)
  await enable(true)
  await tap(p,'ヒント')
  await p.locator('.mj-quiz .mj-rack .is-hint').first().click()
  await enable(false)
  await hidden(p,'.is-hint')
  await tap(p,'答える')
  assert.match(await p.locator('.mj-feedback.good').innerText(),/ヒントで正解/)
  await close(p)
  console.log('both tutorials, drill, daily Mahjong and hint grading OK')
}
async function tabs(p){
  const q=await p.context().newPage()
  if(has('shell'))await q.route(url,r=>r.fulfill({path:'public/offline.html',contentType:'text/html;charset=utf-8'}))
  await q.goto(url,{waitUntil:'domcontentloaded'})
  q.setDefaultTimeout(12000)
  const enable=on=>toggle(q,on)
  await study(p,enable)
  await enable(true)
  await p.evaluate(()=>{
    const Native=window.Worker
    window.Worker=class{
      constructor(file,options){
        if(options?.name!=='banbiyori-hint')return new Native(file,options)
        window.delayed=this
      }
      postMessage(){}
      terminate(){window.terminated=true}
    }
  })
  await begin(p,'リバーシ')
  await tap(p,'ヒント')
  await p.waitForFunction(()=>!!window.delayed)
  await enable(false)
  await p.waitForFunction(()=>window.terminated)
  await p.evaluate(()=>delayed.onmessage({data:{}}))
  await none(p)
  await enable(true)
  await p.locator('.hint-button[aria-pressed=false]').waitFor()
  await hidden(p,'.hint-card,.hint-wait')
  await p.locator('.cell.enabled').first().click()
  await leave(p)
  await q.close()
  console.log('late worker discarded, new request needed after enabling')
}
async function denied(){
  const p=await device(320,656)
  await p.evaluate(()=>{
    const save=Storage.prototype.setItem
    Storage.prototype.setItem=function(k,v){
      if(k==='banbiyori-hints'||k==='banbiyori-audio')throw new DOMException('quota','QuotaExceededError')
      return save.call(this,k,v)
    }
  })
  await settings(p)
  await option(p).click()
  await option(p,'効果音').click()
  await p.locator('dialog [role=status]').filter({hasText:/保存/}).first().waitFor()
  await bounds(p,'settings-denied')
  await close(p)
  await begin(p,'五目並べ')
  await none(p)
  await settings(p)
  for(const name of ['ヒント','効果音'])assert.equal(await option(p,name).getAttribute('aria-checked'),'false')
  await p.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await p.locator('.lobby').waitFor()
  await hidden(p,'.match,dialog[open]')
  await settings(p)
  for(const name of ['ヒント','効果音'])assert.equal(await option(p,name).getAttribute('aria-checked'),'false')
  assert.match(await p.locator('dialog').innerText(),/変更を保存できませんでした/)
  console.log('write denied: both switches and warning survive page restoration')
}
try{
  await denied()
  const p=await device(390,844)
  await settingsFlow(p)
  await boards(p)
  if(!has('offline')&&!url.startsWith('file:'))await tabs(p)
  assert.deepEqual(errors,[])
  console.log('settings OK')
}finally{await browser.close()}
