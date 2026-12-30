import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const lobby=p=>p.locator('.game-card.memory')
const menu=(p,label)=>p.locator('.modes.memory').getByText(label,{exact:true})
const card=(p,i)=>p.locator('.mm-slot').nth(i)
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/memory-qa/'+name+(wk?'-wk':'')+'.png'}):null
async function start(p,mode,size,count){
  await lobby(p).click()
  await menu(p,mode).click()
  if(count)await menu(p,count+'人').click()
  await menu(p,size+'枚').click()
  // Keep the deal in order for scripted shared rounds only. Solo still has to
  // solve a freshly shuffled deck by watching the faces actually shown.
  if(count)await p.evaluate(()=>{crypto.getRandomValues=a=>a.map((_,i)=>i)})
  await button(p,'ゲーム開始').click()
  if(count)await p.evaluate(()=>{delete crypto.getRandomValues})
  await card(p,size-1).waitFor()
}
async function exitGame(p){
  await p.locator('dialog.mm-game .modal-head .icon[aria-label="閉じる"]').click()
  await button(p,'終了してホームへ').click()
  await lobby(p).waitFor()
}
async function fits(p,w,h,n){
  await p.setViewportSize({width:w,height:h})
  await p.waitForFunction(([width,height])=>{
    const area=document.querySelector('.mm-game')
    return area.clientWidth===width&&area.clientHeight===height
  },[w,h])
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
  const rects=await p.locator('.mm-slot').evaluateAll(els=>els.map(e=>{
    const {x,y,width,height}=e.getBoundingClientRect()
    return {x,y,width,height,visible:e.contains(document.elementFromPoint(x+width/2,y+height/2))}
  }))
  assert.equal(rects.length,n)
  for(const r of rects)assert.ok(r.visible&&r.x>=0&&r.y>=0&&r.x+r.width<=w+1&&r.y+r.height<=h+1&&r.width>=26,
    JSON.stringify({w,h,n,r}))
  assert.ok(await p.locator('.mm-game').evaluate(e=>e.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight+1))
}

async function solve(p,n){
  const seen=new Map(),left=new Set(Array.from({length:n},(_,i)=>i))
  async function reveal(i){
    await card(p,i).click()
    const rank=await card(p,i).locator('.mm-front text').first().textContent()
    seen.set(i,rank)
    return rank
  }
  let attempts=0
  while(left.size&&++attempts<=n){
    const pick=(except,rank)=>[...left].find(i=>i!==except&&seen.get(i)===rank)
    const first=[...left].find(i=>seen.has(i)&&pick(i,seen.get(i))!==undefined)??pick()
    const a=await reveal(first)
    const second=pick(first,a)??pick(first)
    const b=await reveal(second)
    if(a===b){
      left.delete(first)
      left.delete(second)
      assert.equal(await p.locator('.mm-left b').textContent(),left.size/2+'組',
        'the displayed count agrees with the pair announcement during the reveal')
    }
    await p.locator('.mm-front').first().waitFor({state:'detached'})
  }
  assert.equal(left.size,0)
  return attempts
}

try{
  const p=await f.device(null,1280,820)
  assert.equal(await lobby(p).count(),1)
  await lobby(p).scrollIntoViewIfNeeded()
  await capture(p,'home')
  await lobby(p).click()
  await menu(p,'チュートリアル').waitFor()
  await capture(p,'choose')
  await menu(p,'チュートリアル').click()
  for(const i of [0,1,0,2,1,3]){
    await p.locator('.mm-slot.hint').waitFor()
    assert.ok(await card(p,i).evaluate(e=>e.classList.contains('hint')))
    await card(p,i).click()
    if(i===1&&await p.locator('.mm-front').count()===2)await capture(p,'lesson')
  }
  await button(p,'ゲームを選ぶ').click()
  await menu(p,'ひとりで遊ぶ').click()
  await button(p,'ゲーム開始').click()
  await fits(p,1280,820,24)
  await capture(p,'table')
  assert.equal(await p.locator('.mm-front').count(),0)
  assert.match(await card(p,0).getAttribute('aria-label'),/伏せ札/)
  await card(p,0).focus()
  await p.keyboard.press('ArrowRight')
  assert.ok(await card(p,1).evaluate(e=>e===document.activeElement))
  await p.keyboard.press('Enter')
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('.mm-front').count(),1)
  await card(p,0).click()
  await card(p,2).dispatchEvent('click')
  assert.equal(await p.locator('.mm-front').count(),2)
  await capture(p,'pair')
  assert.ok(await p.evaluate(()=>window.banbiyoriBack()))
  await button(p,'続ける').waitFor()
  await p.waitForTimeout(1700)
  assert.equal(await p.locator('.mm-front').count(),2)
  await button(p,'続ける').click()
  await p.locator('.mm-front').first().waitFor({state:'detached'})
  await exitGame(p)
  for(const size of [52,24,12]){
    await start(p,size===52?'1台で遊ぶ':'ひとりで遊ぶ',size,size===52?4:null)
    for(const [w,h] of [[320,480],[390,844],[844,390],[640,320],[768,1024],[1440,900]]){
      await fits(p,w,h,size)
      if([390,844,1440].includes(w))await capture(p,'board-'+size+'-'+w)
      if(size===52&&w===390){
        await card(p,48).focus()
        await p.keyboard.press('ArrowUp')
        assert.ok(await card(p,43).evaluate(e=>document.activeElement===e),'move straight up from the centered last row')
        await p.keyboard.press('ArrowDown')
        assert.ok(await card(p,48).evaluate(e=>document.activeElement===e))
      }
    }
    if(size===52){
      await card(p,0).click()
      await card(p,4).click()
      await p.locator('.mm-front').first().waitFor({state:'detached'})
      assert.match(await p.locator('.mm-status').innerText(),/2番/)
    }
    if(size!==12)await exitGame(p)
  }
  const attempts=await solve(p,12)
  await button(p,'もう一度').waitFor()
  const summary=await p.locator('.mm-summary').innerText()
  assert.match(summary,new RegExp(attempts+'手'))
  assert.match(summary,new RegExp((attempts-6)+'回'))
  await capture(p,'result')
  await button(p,'もう一度').click()
  await card(p,11).waitFor()
  assert.equal(await p.locator('.mm-front,.mm-slot.taken').count(),0)
  await exitGame(p)
  await p.setViewportSize({width:375,height:667})
  await start(p,'1台で遊ぶ',12,4)
  for(const [i,j,seat] of [[0,2,1],[0,2,2],[0,1,3],[2,3,3],[4,6,3],[4,5,4],[6,7,4],[8,10,4],[8,9,1],[10,11,1]]){
    assert.match(await p.locator('.mm-status').innerText(),new RegExp(seat+'番の手番'))
    await card(p,i).click()
    await card(p,j).click()
    await p.locator('.mm-front').first().waitFor({state:'detached'})
  }
  assert.deepEqual(await p.locator('.mm-stats b').allInnerTexts(),['2組','0組','2組','2組'])
  assert.equal(await p.locator('.mm-summary h3').innerText(),'引き分け')
  await capture(p,'shared')
  await button(p,'もう一度').click()
  await card(p,11).waitFor()
  assert.equal(await p.locator('.mm-score.count-4 .current').count(),1)
  await exitGame(p)
  console.log('memory local OK',wk?'WebKit':'Chrome',attempts,'moves')
}finally{await f.close()}
