// node --experimental-strip-types test/billiards-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const lobby=p=>p.locator('.game-card.billiards')
const menu=(p,label)=>p.locator('.modes.billiards').getByText(label,{exact:true})
const table=p=>p.locator('.bl-table')
const shootButton=p=>p.locator('.bl-controls .primary')
const balls=p=>p.locator('.bl-ball').evaluateAll(els=>els.map(e=>e.dataset.ball+' '+e.getAttribute('transform')))
const score=p=>p.locator('.bl-game .mm-score').innerText()
const guide=p=>p.locator('.bl-guide path').getAttribute('d')
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/billiards-qa/'+name+(wk?'-wk':'')+'.png'}):null
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))

async function open(p,mode){
  await lobby(p).click()
  await menu(p,mode).click()
}
async function exitGame(p){
  await p.locator('dialog.bl-game .modal-head [aria-label="閉じる"]').click()
  await button(p,'終了してホームへ').click()
  await lobby(p).waitFor()
}
async function setHidden(p,hidden){
  await p.evaluate(value=>{
    Object.defineProperty(document,'hidden',{configurable:true,get:()=>value})
    document.dispatchEvent(new Event('visibilitychange'))
  },hidden)
}
// Every ball must be on screen and not covered by a control.
async function fits(p,w,h){
  await p.setViewportSize({width:w,height:h})
  await p.waitForFunction(width=>document.querySelector('.bl-game').clientWidth===width,w)
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const rects=await p.locator('.bl-ball').evaluateAll(els=>els.map(e=>{
    const {x,y,width,height}=e.getBoundingClientRect()
    return {x,y,width,height,visible:e.contains(document.elementFromPoint(x+width/2,y+height/2))}
  }))
  for(const r of rects)assert.ok(r.visible&&r.x>=0&&r.y>=0&&r.x+r.width<=w+1&&r.y+r.height<=h+1&&r.width>=6,JSON.stringify({w,h,r}))
  const controls=await shootButton(p).boundingBox()
  const bar=await p.locator('.bl-controls').evaluate(e=>e.scrollWidth-e.clientWidth)
  assert.ok(bar<=1,JSON.stringify({w,h,bar}))
  assert.ok(controls.y+controls.height<=h+1&&controls.x+controls.width<=w+1,JSON.stringify({w,h,controls}))
}

async function missedLesson(){
  // A missed practice shot resets the rack and can be closed without resigning.
  const p=await f.device(null,390,844)
  await open(p,'チュートリアル')
  const original=await balls(p)
  await p.mouse.move(180,450)
  await p.mouse.down()
  await p.mouse.move(66,450)
  await p.mouse.up()
  await p.locator('.mm-status').filter({hasText:'もう一度'}).waitFor({timeout:3500})
  assert.deepEqual(await balls(p),original)
  await p.locator('dialog.bl-game .modal-head [aria-label="閉じる"]').click()
  await p.locator('.modes.billiards').waitFor({timeout:2000})
  await p.close()
}

async function lesson(){
  const p=await f.device(null,390,844,{motion:true})
  await lobby(p).click()
  await p.locator('.modes.billiards').getByRole('button',{name:'チュートリアル'}).click()
  assert.equal(await p.locator('.bl-ball').count(),3)
  assert.equal(await table(p).locator('.bl-cue').count(),1)
  await capture(p,'lesson')
  await shootButton(p).click()
  assert.equal(await table(p).locator('.bl-cue').count(),0)
  // Nothing else can be done while the balls roll.
  assert.equal(await shootButton(p).isDisabled(),true)
  assert.equal(await p.locator('.mm-summary').count(),0)
  await p.getByText('練習クリア！').waitFor()
  await p.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
  await lobby(p).waitFor()
  await p.close()
}

async function turnDuringReplay(){
  const p=await f.device(null,390,844,{motion:true})
  await open(p,'1台で遊ぶ')
  // Too short to reach the rack. The foul must not appear before the stop.
  const before=await score(p)
  const white=await p.locator('.bl-ball[data-ball="0"]').boundingBox()
  const x=white.x+white.width/2,y=white.y+white.height/2
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x,y-63,{steps:3})
  await p.locator('.shot-status.ready').waitFor()
  const level=await p.locator('.bl-controls input').inputValue()
  assert.ok(Number(level)<39)
  await p.mouse.up()
  await p.getByText('球が動いています').waitFor()
  assert.equal(await score(p),before)
  assert.equal(await p.locator('.bl-controls input').inputValue(),level)
  assert.equal(await button(p,'手球を置く').count(),0)
  await p.getByText('反則！ 2番は手球を置いて打てます').waitFor()
  assert.match(await p.locator('.mm-score .current').innerText(),/2番/)
  await p.close()
}

async function shared(){
  const p=await f.device(null,390,844)
  await open(p,'1台で遊ぶ')
  assert.equal(await p.locator('.bl-ball').count(),16)
  assert.equal(await p.locator('.bl-ball[aria-label="11番 ストライプ"]').count(),1)
  for(const [w,h] of [[330,320],[390,360],[320,320],[360,390],
    ...[429,430,431].map(h=>[320,h]),...[409,410,411].map(w=>[w,320]),[320,480],[390,844],[568,320],[844,390],[460,461],[651,661],
    ...[459,460,461].flatMap(h=>[[320,h],[844,h]]),[1280,720]])await fits(p,w,h)
  await capture(p,'wide')
  await p.setViewportSize({width:390,height:844})

  // A tap only aims. A stroke is covered separately on both axes.
  const start=await balls(p),before=await guide(p)
  const box=await table(p).boundingBox()
  await p.mouse.click(box.x+box.width*.8,box.y+box.height*.6)
  assert.notEqual(await guide(p),before)
  assert.deepEqual(await balls(p),start)

  // Keyboard: fine and coarse turns, strength, then shoot.
  await table(p).focus()
  const aimed=await guide(p)
  await p.keyboard.press('Shift+ArrowRight')
  assert.notEqual(await guide(p),aimed)
  const slider=p.locator('.bl-controls input')
  await p.keyboard.press('ArrowDown')
  assert.equal(await slider.inputValue(),'85')
  assert.equal(await p.locator('.bl-controls label b').innerText(),'85')
  // A weak shot reaches nothing: a foul that hands over the cue ball.
  await slider.fill('1')
  await table(p).focus()
  await p.keyboard.press('Enter')
  await p.getByText('反則！ 2番は手球を置いて打てます').waitFor()
  // The keyboard stays on the table, and the next turn starts from fresh aim.
  const focused=()=>p.evaluate(()=>document.activeElement.getAttribute('class'))
  assert.match(await focused(),/bl-table/)
  assert.equal(await slider.inputValue(),'45')

  for(const [w,h] of [[330,320],[390,360],[320,320],[360,390],[410,320],[568,320],[390,844]])await fits(p,w,h)
  const cue=()=>p.locator('.bl-ball[data-ball="0"]').getAttribute('transform')
  const home=await cue()
  await button(p,'手球を置く').click()
  await table(p).focus()
  assert.equal(await table(p).locator('.bl-cue').count(),0)
  assert.match(await p.locator('.bl-play .mm-status').innerText(),/配置中/)
  await p.keyboard.press('ArrowUp')
  assert.notEqual(await cue(),home)
  for(let i=0;i<80;i++)await p.keyboard.press('ArrowLeft')
  const edge=await cue()
  await p.keyboard.press('ArrowLeft')
  assert.equal(await cue(),edge,'the cue ball cannot leave the table')
  await p.keyboard.press('Enter')
  assert.equal(await button(p,'手球を置く').getAttribute('aria-pressed'),'false')

  await p.locator('dialog.bl-game .modal-head [aria-label="閉じる"]').click()
  await button(p,'続ける').click()
  assert.equal(await cue(),edge)
  // Only explicit placement moves the ball. Either a drag or a tap confirms it.
  await button(p,'手球を置く').click()
  const felt=await p.locator('.bl-felt').boundingBox()
  const spot=(x,y)=>[felt.x+felt.width*x,felt.y+felt.height*y]
  const from=await p.locator('.bl-ball[data-ball="0"]').boundingBox()
  await p.mouse.move(from.x+from.width/2,from.y+from.height/2)
  await p.mouse.down()
  await p.mouse.move(...spot(.5,.4),{steps:5})
  await p.mouse.up()
  const dragged=await cue()
  assert.notEqual(dragged,edge)
  assert.equal(await button(p,'手球を置く').getAttribute('aria-pressed'),'false')
  await button(p,'手球を置く').click()
  await p.mouse.click(...spot(.3,.3))
  assert.notEqual(await cue(),dragged)
  assert.match(await p.locator('.mm-score .current').innerText(),/2番/)
  const white=await p.locator('.bl-ball[data-ball="0"]').boundingBox()
  await p.mouse.move(white.x+white.width/2,white.y+white.height/2)
  await p.mouse.down()
  await p.mouse.move(white.x+40,white.y)
  await p.mouse.up()
  await p.locator('.mm-score .current').filter({hasText:'1番'}).waitFor()
  await exitGame(p)
  // A new game starts with the first player again.
  await open(p,'1台で遊ぶ')
  await p.getByText('1番の番').waitFor()
  await exitGame(p)
  await p.close()
}

async function cpu(){
  const p=await f.device(null,390,844)
  const layout=async()=>(await balls(p)).join()
  // The CPU moves once the table differs from the position it was handed.
  const moved=old=>p.waitForFunction(old=>[...document.querySelectorAll('.bl-ball')]
    .map(e=>e.dataset.ball+' '+e.getAttribute('transform')).join()!==old,old)
  async function start(){
    await open(p,'CPUと対戦')
    await button(p,'ゲーム開始').click()
  }
  async function miss(){
    await p.locator('.bl-controls input').fill('1')
    await p.locator('.mm-status').evaluate(e=>{window.status0=e})
    await shootButton(p).click()
    // The button is disabled for the other side, so focus moves to the table,
    // and the live region stays in place to be read out.
    assert.match(await p.evaluate(()=>document.activeElement.getAttribute('class')),/bl-table/)
    assert.ok(await p.locator('.mm-status').evaluate(e=>e===window.status0))
    return layout()
  }
  await start()
  let handed=await miss()
  // A dialog stops the CPU; closing it lets the same turn continue.
  await p.locator('dialog.bl-game [aria-label="遊び方"]').click()
  await wait(2000)
  assert.equal(await layout(),handed)
  await button(p,'戻る').click()
  await moved(handed)
  // Hidden pages do not advance either.
  await exitGame(p)
  await start()
  handed=await miss()
  await setHidden(p,true)
  await wait(2000)
  assert.equal(await layout(),handed)
  await setHidden(p,false)
  await moved(handed)
  // Leaving drops the pending CPU shot: the next game stays untouched.
  await exitGame(p)
  await start()
  await miss()
  await exitGame(p)
  await open(p,'ひとりで遊ぶ')
  const fresh=await layout()
  await wait(1500)
  assert.equal(await layout(),fresh)
  assert.match(await score(p),/打数\s0/)
  await exitGame(p)
  await p.close()
}

async function memberRecord(){
  const [one]=await f.friends()
  const p=await f.device(one,390,844)
  await open(p,'CPUと対戦')
  await button(p,'強い').click()
  await button(p,'ゲーム開始').click()
  const summary=p.locator('.mm-summary')
  for(let turn=0;turn<60&&!await summary.count();turn++){
    await p.locator('.bl-controls input:enabled, .mm-summary').first().waitFor({timeout:60000})
    if(await summary.count())break
    await p.locator('.bl-controls input').fill('1')
    await shootButton(p).click()
  }
  await summary.getByText('対戦成績を保存しました').waitFor()
  await summary.getByText('ホーム',{exact:true}).click()
  await p.locator('.results-open').first().click()
  await p.locator('.past-game.billiards').waitFor()
  await p.close()
}

try{
  await turnDuringReplay()
  await memberRecord()
  await missedLesson()
  await lesson()
  await shared()
  await cpu()
  console.log('billiards browser: ok'+(wk?' (webkit)':''))
}finally{await f.close()}
