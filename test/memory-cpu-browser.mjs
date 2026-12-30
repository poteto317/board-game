import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const scene=await fixture()
const hidden=(p,value)=>p.evaluate(next=>{
  if(next)Object.defineProperty(document,'hidden',{configurable:true,value:true})
  else delete document.hidden
  document.dispatchEvent(new Event('visibilitychange'))
},value)

async function live(p){
  // A miss followed by all six CPU pairs takes 1.35 + 6 × 2.4 seconds,
  // longer than the fixture's 15-second default even without rendering.
  await p.waitForFunction(()=>document.querySelector('.mm-slot[aria-disabled=false],.mm-summary'),undefined,{timeout:30000})
  return p.locator('.mm-slot[aria-disabled=false]')
}

try{
  const [owner]=await scene.friends()
  const p=await scene.device(owner,375,667)
  await p.locator('.tutorial-open').click()
  await p.locator('.tutorial-course.memory').click()
  await p.locator('.mm-slot.hint').waitFor()
  await p.locator('.mm-game [aria-label="閉じる"]').click()
  await p.locator('dialog[open] .modal-head [aria-label="閉じる"]').click()
  await p.locator('.solo-shortcut').click()
  await p.locator('.solo-game.memory').click()
  await p.locator('.level.hard').click()
  await p.getByText('12枚',{exact:true}).click()
  // Rotate each permutation once and have the CPU choose the first unknown
  // position. This exercises its longest streak. Keep real result IDs.
  await p.evaluate(()=>{
    const random=crypto.getRandomValues.bind(crypto)
    crypto.getRandomValues=a=>a instanceof Uint32Array?a.fill(0):random(a)
  })
  await button(p,'ゲーム開始').click()
  const slots=p.locator('.mm-slot')
  await slots.nth(0).click()
  await slots.nth(1).click()
  await p.locator('.mm-status').getByText(/交代/).waitFor()
  await hidden(p,true)
  await p.waitForTimeout(1650)
  assert.equal(await p.locator('.mm-front').count(),2)
  await hidden(p,false)
  await p.locator('.mm-status').getByText(/CPU/).waitFor()
  await button(p,'遊び方').click()
  await p.waitForTimeout(1000)
  assert.equal(await p.locator('.mm-front').count(),0)
  await button(p,'戻る').click()
  await p.locator('.mm-front').first().waitFor()
  assert.equal(await p.locator('.mm-slot[aria-disabled=false]').count(),0)
  console.log('CPU and settlement pause OK')
  let humanMoves=0
  while(humanMoves<36){
    const choices=await live(p)
    if(!await choices.count())break
    await choices.first().click()
    humanMoves++
  }
  await p.locator('.mm-summary').getByText('対戦成績を保存しました').waitFor()
  const scores=await p.locator('.mm-stats b').allInnerTexts()
  assert.deepEqual(scores,['0組','6組'])
  await p.evaluate(()=>{delete crypto.getRandomValues})
  await button(p,'もう一度').click()
  await slots.nth(11).waitFor()
  assert.equal(await p.locator('.mm-slot.taken,.mm-front').count(),0)
  await p.locator('.mm-game [aria-label="閉じる"]').click()
  await button(p,'終了してホームへ').click()
  await p.locator('.results-open').click()
  await p.locator('.result-game.memory').click()
  const row=p.locator('.past-game.memory')
  assert.match(await row.first().innerText(),/強い/)
  assert.equal(await row.count(),1)
  assert.match(await p.locator('[data-row=hard]').innerText(),/1/)
  console.log('CPU',wk?'WebKit':'Chrome',scores,'rematch and one saved result OK')
}finally{await scene.close()}
