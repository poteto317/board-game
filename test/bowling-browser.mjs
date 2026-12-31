// node --experimental-strip-types test/bowling-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const lobby=p=>p.locator('.game-card.bowling')
const menu=(p,label)=>p.locator('.modes.bowling').getByText(label,{exact:true})
const laneView=p=>p.locator('.bw-lane')
const throwButton=p=>p.locator('.bw-controls .primary')
const slider=(p,name)=>p.locator('.bw-controls label').filter({hasText:name}).locator('input')
const status=p=>p.locator('.bw-play .mm-status')
const ball=p=>p.locator('.bw-ball').getAttribute('transform')
const guide=p=>p.locator('.bw-guide').getAttribute('d')
const card=p=>p.locator('.bw-play .bw-card').innerText()
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/bowling-qa/'+name+(wk?'-wk':'')+'.png'}):null
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const focused=p=>p.evaluate(()=>document.activeElement.getAttribute('class'))

async function open(p,mode){
  await lobby(p).click()
  await menu(p,mode).click()
}
async function exitGame(p){
  await p.locator('dialog.bw-game .modal-head [aria-label="閉じる"]').click()
  await button(p,'終了してホームへ').click()
  await lobby(p).waitFor()
}
async function setHidden(p,hidden){
  await p.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>value})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)
}
// Every pin, the ball and the button must be on screen and not covered.
async function fits(p,w,h){
  await p.setViewportSize({width:w,height:h})
  await p.waitForFunction(width=>document.querySelector('.bw-game').clientWidth===width,w)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const rects=await p.locator('[data-pin],.bw-ball,.bw-controls .primary').evaluateAll(els=>els.map(e=>{
    const {x,y,width,height}=e.getBoundingClientRect()
    return {x,y,width,height,visible:e.contains(document.elementFromPoint(x+width/2,y+height/2))}
  }))
  assert.equal(rects.length,12)
  const overflow=await p.locator('.bw-play').evaluate(e=>e.scrollHeight-e.clientHeight)
  assert.ok(overflow<=1,JSON.stringify({w,h,overflow}))
  const excess=await p.locator('.bw-controls,.bw-card,.bw-play').evaluateAll(els=>els.map(e=>e.scrollWidth-e.clientWidth))
  assert.ok(excess.every(n=>n<=1),JSON.stringify({w,h,excess}))
  for(const r of rects)assert.ok(r.visible&&r.x>=0&&r.y>=0&&r.x+r.width<=w+1&&r.y+r.height<=h+1&&r.width>=7,JSON.stringify({w,h,r}))
}

async function lesson(){
  const p=await f.device(null,390,844,{motion:true})
  await lobby(p).click()
  await p.locator('.modes.bowling').getByRole('button',{name:'チュートリアル'}).click()
  assert.equal(await p.locator('[data-pin]').count(),10)
  assert.ok((await guide(p)).length>10)
  assert.equal(await p.locator('.bw-card th').count(),10)
  assert.equal(await p.locator('.bw-card [aria-current]').innerText(),'1')
  assert.match(await card(p),/1投目/)
  await capture(p,'lesson')
  await throwButton(p).click()
  assert.equal(await throwButton(p).isDisabled(),true)
  assert.equal(await p.locator('.mm-summary').count(),0)
  await p.getByText('ストライク！ 練習クリア').waitFor()
  await p.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
  await lobby(p).waitFor()
  await p.close()
}

// A missed practice ball says so and can be tried again.
async function missedLesson(){
  const p=await f.device(null,390,844,{motion:true})
  await lobby(p).click()
  await p.locator('.modes.bowling').getByRole('button',{name:'チュートリアル'}).click()
  const start=await guide(p)
  await laneView(p).focus()
  for(let i=0;i<40;i++)await p.keyboard.press('ArrowRight')
  await slider(p,'曲がり').fill('35')
  await slider(p,'強さ').fill('29')
  await throwButton(p).click()
  await status(p).filter({hasText:'球が転がっています'}).waitFor()
  assert.equal(await slider(p,'曲がり').inputValue(),'35')
  assert.equal(await slider(p,'強さ').inputValue(),'29')
  await status(p).filter({hasText:'もう一度'}).waitFor()
  assert.equal(await slider(p,'曲がり').inputValue(),'0')
  assert.equal(await slider(p,'強さ').inputValue(),'60')
  assert.equal(await guide(p),start)
  assert.equal(await p.locator('[data-pin]').count(),10)
  assert.equal(await p.locator('.bw-sign').textContent(),'BOWL')
  await p.locator('dialog.bw-game .modal-head [aria-label="閉じる"]').click()
  await p.locator('.modes.bowling').waitFor({timeout:2000})
  await p.close()
}

// The sheet keeps the old numbers until the pins have been seen to fall.
async function quietSheet(){
  const p=await f.device(null,390,844,{motion:true})
  await open(p,'ひとりで遊ぶ')
  const blank=await card(p)
  await throwButton(p).click()
  await status(p).filter({hasText:'球が転がっています'}).waitFor()
  assert.equal(await card(p),blank)
  assert.equal(await p.locator('.bw-sign').textContent(),'BOWL')
  await status(p).filter({hasText:'球が転がっています'}).waitFor({state:'detached'})
  await p.waitForFunction(()=>document.querySelector('.bw-play .bw-card td').textContent!=='')
  assert.notEqual(await p.locator('.bw-sign').textContent(),'BOWL')
  await p.close()
}

async function solo(){
  const p=await f.device(null,390,844)
  await open(p,'ひとりで遊ぶ')
  for(const [w,h] of [[320,480],[390,844],[844,390],[1280,720]])await fits(p,w,h)
  await capture(p,'wide')
  await p.setViewportSize({width:390,height:844})
  assert.equal(await button(p,'投了').count(),0)

  // Tapping aims and a horizontal drag on the ball moves the player.
  const box=await laneView(p).boundingBox()
  const before=await guide(p),start=await ball(p)
  await p.mouse.move(box.x+box.width*.62,box.y+box.height*.3)
  await p.mouse.down()
  await p.mouse.up()
  assert.notEqual(await guide(p),before)
  assert.equal(await ball(p),start)
  assert.match(await card(p),/1番|あなた/)
  const at=await p.locator('.bw-ball').boundingBox()
  await p.mouse.move(at.x+at.width/2,at.y+at.height/2)
  await p.mouse.down()
  await p.mouse.move(at.x+at.width*2,at.y+at.height/2,{steps:4})
  await p.mouse.up()
  assert.notEqual(await ball(p),start)

  await laneView(p).focus()
  const aimed=await guide(p),stood=await ball(p)
  await p.keyboard.press('ArrowRight')
  assert.notEqual(await guide(p),aimed)
  assert.equal(await ball(p),stood)
  await p.keyboard.press('Shift+ArrowLeft')
  assert.notEqual(await ball(p),stood)
  await p.keyboard.press('ArrowDown')
  assert.equal(await slider(p,'強さ').inputValue(),'55')
  assert.equal(await p.locator('.bw-controls label b').last().innerText(),'55')
  await slider(p,'曲がり').fill('-25')
  assert.equal(await p.locator('.bw-controls label b').first().innerText(),'左 25')
  await laneView(p).focus()
  await status(p).evaluate(e=>{window.status0=e})
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>document.querySelector('.bw-card td').textContent!=='')
  // Focus, the live region and the settings survive the throw.
  assert.match(await focused(p),/bw-lane/)
  assert.ok(await status(p).evaluate(e=>e===window.status0))
  assert.equal(await slider(p,'強さ').inputValue(),'55')

  // Ten frames to a final score.
  const summary=p.locator('.mm-summary')
  for(let i=0;i<24&&!await summary.count();i++)await throwButton(p).click()
  await summary.locator('h3').filter({hasText:/^\d+点$/}).waitFor()
  assert.equal(await summary.locator('.bw-card td[data-frame]').count(),10)
  assert.notEqual(await summary.locator('.bw-total td').last().innerText(),'')
  await button(p,'もう一度').click()
  assert.equal(await p.locator('.bw-card caption b').innerText(),'0')
  await exitGame(p)
  await p.close()
}

async function layoutPlayers(count){
  const p=await f.device(null,390,844)
  await open(p,'1台で遊ぶ')
  await button(p,count+'人').click()
  await button(p,'ゲーム開始').click()
  await fits(p,330,320)
  // Even when the full score grid is collapsed, each player's frames must
  // be readable from the detailed view.
  await button(p,'全員のスコアを見る').click()
  const all=p.getByRole('dialog',{name:'全員のスコア'})
  assert.equal(await all.locator('table').count(),count)
  assert.equal(await all.locator('td[data-frame]:visible').count(),10*count)
  await button(p,'戻る').click()
  const widths=[320,390,568,610,610,780,1024]
  const sizes=[[390,360],[320,320],[360,390],[430,375],[490,380],
    ...[419,420,421].map(h=>[320,h]),...[509,510,511].map(w=>[w,360]),[390,844],[320,480],[568,320],[844,390],[1280,720],
    ...[460,560,600,660,680,800].flatMap((h,i)=>[h-1,h,h+1].flatMap(height=>[
      [Math.min(widths[i],height-1),height],[widths.at(-1),height]
    ]))]
  for(const [w,h] of sizes)await fits(p,w,h)
  await p.close()
}

async function shared(){
  const p=await f.device(null,844,390)
  await open(p,'1台で遊ぶ')
  await button(p,'3人').click()
  await button(p,'ゲーム開始').click()
  assert.equal(await p.locator('.bw-play .bw-card table.current').count(),1)
  await button(p,'全員のスコアを見る').click()
  assert.equal(await p.getByRole('dialog',{name:'全員のスコア'}).locator('table').count(),3)
  await button(p,'戻る').click()
  await fits(p,844,390)
  await fits(p,320,480)
  // Two gutter balls end a frame and pass the turn.
  await laneView(p).focus()
  for(const name of ['1番','2番','3番','1番']){
    await status(p).filter({hasText:name+'の番'}).waitFor()
    if(name==='1番'&&await p.locator('.bw-play td').first().innerText())break
    for(let i=0;i<12;i++)await p.keyboard.press('Shift+ArrowRight')
    for(let i=0;i<50;i++)await p.keyboard.press('ArrowRight')
    await slider(p,'曲がり').fill('100')
    await throwButton(p).click()
    await status(p).filter({hasText:'ガター'}).waitFor()
    await throwButton(p).click()
  }
  await button(p,'全員のスコアを見る').click()
  const all=p.getByRole('dialog',{name:'全員のスコア'})
  assert.deepEqual(await all.locator('td[data-frame="1"]').allInnerTexts(),['- -','- -','- -'])
  await button(p,'戻る').click()
  await exitGame(p)
  await p.close()
}

async function cpu(){
  const p=await f.device(null,390,844)
  async function start(){
    await open(p,'CPUと対戦')
    await button(p,'ゲーム開始').click()
  }
  // Two balls, or one strike, hand the lane to the CPU.
  async function yourFrame(){
    await throwButton(p).click()
    if(await p.locator('.bw-controls .primary:enabled').count())await throwButton(p).click()
    return card(p)
  }
  const moved=old=>p.waitForFunction(old=>document.querySelector('.bw-play .bw-card').innerText!==old,old)
  await start()
  let handed=await yourFrame()
  await p.locator('dialog.bw-game [aria-label="遊び方"]').click()
  await wait(2000)
  assert.equal(await card(p),handed)
  await button(p,'戻る').click()
  await moved(handed)
  await exitGame(p)
  await start()
  handed=await yourFrame()
  await setHidden(p,true)
  await wait(2000)
  assert.equal(await card(p),handed)
  await setHidden(p,false)
  await moved(handed)
  // Leaving drops the pending CPU ball; the next game stays untouched.
  await exitGame(p)
  await start()
  await yourFrame()
  await exitGame(p)
  await start()
  const fresh=await card(p)
  await wait(1500)
  assert.equal(await card(p),fresh)
  await exitGame(p)
  await p.close()
}

async function memberRecord(){
  const [one]=await f.friends()
  const p=await f.device(one,390,844)
  await open(p,'CPUと対戦')
  await button(p,'ゲーム開始').click()
  const summary=p.locator('.mm-summary')
  for(let i=0;i<30&&!await summary.count();i++){
    await p.locator('.bw-controls .primary:enabled, .mm-summary').first().waitFor({timeout:60000})
    if(!await summary.count())await throwButton(p).click()
  }
  await summary.getByText('対戦成績を保存しました').waitFor()
  await summary.getByText('ホーム',{exact:true}).click()
  await p.locator('.results-open').first().click()
  await p.locator('.past-game.bowling').waitFor()
  await p.close()
}

async function entries(){
  const p=await f.device(null,390,844)
  await p.locator('.tutorial-open').click()
  await p.locator('[data-course="bowling"]').click()
  await p.locator('.bw-lane').waitFor()
  await p.close()
}

try{
  await lesson()
  await missedLesson()
  await quietSheet()
  await solo()
  await layoutPlayers(2)
  await layoutPlayers(4)
  await shared()
  await cpu()
  await memberRecord()
  await entries()
  console.log('bowling browser: ok'+(wk?' (webkit)':''))
}finally{await f.close()}
