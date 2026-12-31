// node --experimental-strip-types test/bowling-online-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const game=p=>p.locator('.game-card.bowling')
const choose=(p,name)=>p.locator('.modes.bowling').getByText(name,{exact:true})
const shootButton=p=>p.locator('.bw-controls .primary')
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/bowling-qa/'+name+(wk?'-wk':'')+'.png'}):null
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
function gate(){
  const {promise,resolve}=Promise.withResolvers()
  return {promise,resolve}
}
async function desk(code){
  const row=await f.db.prepare('SELECT state FROM rooms WHERE code=?').bind(code).first()
  return JSON.parse(row.state)
}
async function numbered(a,b){
  await game(a).click()
  await choose(a,'部屋をつくる').click()
  const code=await a.locator('.room-code b').innerText()
  await game(b).click()
  await choose(b,'部屋に参加').click()
  const form=b.locator('dialog[open] .join-form')
  await form.locator('input').fill(code)
  await form.locator('button').click()
  for(const p of [a,b])await p.locator('.bw-lane').waitFor()
  return code
}
async function resign(p){
  await button(p,'投了').click()
  await button(p,'投了する').click()
}
const resume=p=>p.locator('.resumes button').filter({hasText:'ボウリング'}).first()

const card=p=>p.locator('.bw-play .bw-card td').allInnerTexts().then(list=>list.join())
const changed=(p,from)=>p.waitForFunction(from=>[...document.querySelectorAll('.bw-play .bw-card td')]
  .map(e=>e.innerText).join()!==from,from)
const sameAs=(p,want)=>p.waitForFunction(want=>[...document.querySelectorAll('.bw-play .bw-card td')]
  .map(e=>e.innerText).join()===want,want)

async function play(){
  const sent=[]
  const a=await f.device(null,390,844,{motion:true,after:async data=>{if(data.op==='move')sent.push(data.move)}})
  const b=await f.device(null,844,390)
  const code=await numbered(a,b)
  assert.equal(await shootButton(b).isDisabled(),true)
  // Both sides see the frame's balls in the same order until the turn passes.
  const empty=await card(a)
  const ball=await a.locator('.bw-ball').boundingBox()
  const x=ball.x+ball.width/2,y=ball.y+ball.height/2
  await a.mouse.move(x,y)
  await a.mouse.down()
  await a.mouse.move(x+54,y)
  await a.getByText('立ち位置を調整中').waitFor()
  // Turn upward, then release beyond the lane with capture. The temporary
  // sideways adjustment must not change the submitted starting position.
  await a.mouse.move(x,55,{steps:5})
  await a.mouse.up()
  await a.getByText('球が転がっています').waitFor()
  assert.equal(await shootButton(a).isDisabled(),true)
  await a.getByText('球が転がっています').waitFor({state:'detached'})
  assert.equal((await desk(code)).match.n,1)
  await changed(a,empty)
  const after=await card(a)
  await sameAs(b,after)
  assert.deepEqual(sent,[{x:0,aim:0,curve:0,power:100}])
  await capture(a,'online')
  await a.locator('.bw-game .modal-head [aria-label="閉じる"]').click()
  await button(a,'ホームに戻る').click()
  await resume(a).click()
  await sameAs(a,after)
  assert.equal(await a.getByText('球が転がっています').count(),0)
  await a.close()
  await b.close()
}

async function gutter(a){
  await a.locator('.bw-lane').focus()
  for(let i=0;i<10;i++)await a.keyboard.press('Shift+ArrowRight')
  for(let i=0;i<44;i++)await a.keyboard.press('ArrowRight')
  await a.getByRole('slider',{name:'曲がり'}).fill('100')
  await shootButton(a).click()
  await a.getByText(/ガター/).waitFor()
}

async function interruptedReplay(){
  const a=await f.device(),b=await f.device(null,390,844,{motion:true})
  await numbered(a,b)
  await button(b,'遊び方').click()
  await gutter(a)
  await b.waitForFunction(()=>document.querySelector('.bw-play .mm-status').textContent==='球が転がっています')
  const first=await b.locator('.bw-ball').getAttribute('transform')
  // A different starting position proves the second replay reached the viewer.
  await a.locator('.bw-lane').focus()
  await a.keyboard.press('Shift+ArrowLeft')
  await shootButton(a).click()
  await b.waitForFunction(old=>document.querySelector('.bw-ball')?.getAttribute('transform')!==old,first)
  await button(b,'戻る').click()
  await b.getByText('球が転がっています').waitFor()
  assert.match(await b.locator('.bw-card strong').innerText(),/2投目/)
  assert.equal(await b.locator('.bw-card td').first().innerText(),'-')
  await sameAs(b,await card(a))
  await a.close()
  await b.close()
}

// Missing the intermediate state must not leave a replay paused on stale scores.
async function skippedThrow(){
  const held=gate(),release=gate()
  let block=false
  const a=await f.device(),b=await f.device(null,390,844,{motion:true,after:async data=>{
    if(!block||data.op!=='read')return
    held.resolve()
    await release.promise
  }})
  try{
    await numbered(a,b)
    await button(b,'遊び方').click()
    block=true
    await held.promise
    await gutter(a)
    await shootButton(a).click()
    await a.waitForFunction(()=>document.querySelector('.bw-card td').textContent==='- -')
    block=false
    release.resolve()
    await sameAs(b,await card(a))
    await button(b,'戻る').click()
    assert.equal(await shootButton(b).isEnabled(),true)
  }finally{
    release.resolve()
    await a.close()
    await b.close()
  }
}

// A poll answered before the throw but delivered after it must not rewind.
async function latePoll(){
  const late=gate(),held=gate()
  let armed=false
  const a=await f.device(null,390,844,{after:async data=>{
    if(!armed||data.op!=='read')return
    armed=false
    held.resolve()
    await late.promise
  }}),b=await f.device()
  const code=await numbered(a,b)
  const empty=await card(a)
  armed=true
  await held.promise
  await shootButton(a).click()
  await changed(a,empty)
  const after=await card(a)
  late.resolve()
  await wait(2000)
  assert.equal(await card(a),after)
  assert.equal((await desk(code)).match.n,1)
  await a.close()
  await b.close()
}

async function lostReply(){
  let dropped=false
  const a=await f.device(null,390,844,{after:data=>{
    if(data.op!=='move'||dropped)return
    dropped=true
    return 'drop'
  }}),b=await f.device()
  const code=await numbered(a,b)
  const empty=await card(a)
  await shootButton(a).click()
  await changed(a,empty)
  await sameAs(b,await card(a))
  assert.ok(dropped)
  assert.equal((await desk(code)).match.n,1)
  await a.close()
  await b.close()
}

async function votes(){
  const a=await f.device(),b=await f.device()
  const code=await numbered(a,b)
  await resign(a)
  await b.locator('.mm-summary').waitFor()
  // A vote that never reaches the server can be offered again.
  let drop=true
  await b.route('**/api/room',route=>{
    if(drop&&route.request().postDataJSON().op==='rematch'){drop=false;return route.abort()}
    return route.fallback()
  })
  await button(b,'もう一度').click()
  // Wait for the failure to show before waiting for it to clear.
  await b.locator('.mm-alert').getByText(/再接続/).waitFor()
  await b.locator('.mm-alert').getByText(/再接続/).waitFor({state:'detached'})
  await button(b,'もう一度').click()
  await b.getByText('相手の返事を待っています').waitFor()
  assert.deepEqual((await desk(code)).votes,[1])
  await a.getByText('相手が再戦を希望しています。').waitFor()
  await button(a,'もう一度').click()
  for(const p of [a,b])await p.getByText('オンライン ・ 2戦目').first().waitFor({state:'attached'})
  assert.equal((await desk(code)).match.turn,1)
  await a.close()
  await b.close()
}

async function records(){
  const [one,two]=await f.friends()
  const a=await f.device(one),b=await f.device(two)
  await numbered(a,b)
  await resign(a)
  for(const p of [a,b])await p.getByText('対戦成績を保存しました').waitFor()
  await b.locator('.mm-summary').getByText('ホーム',{exact:true}).click()
  await game(b).waitFor()
  assert.equal(await resume(b).count(),0)
  await a.close()
  await b.close()
}

async function leaveLastBall(){
  const a=await f.device(null,390,844,{motion:true}),b=await f.device()
  const code=await numbered(a,b)
  const state=await desk(code)
  // One ball of the last frame is left for the first player.
  Object.assign(state.match,{rolls:[[...Array(18).fill(4),1],Array(20).fill(0)],turn:0,fresh:false,n:39})
  await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(state),code).run()
  await a.waitForFunction(()=>document.querySelector('.bw-play .bw-card caption b').textContent!=='0')
  await shootButton(a).click()
  await a.getByText('球が転がっています').waitFor()
  assert.equal((await desk(code)).game.outcome.winner,0)
  await a.locator('.bw-game .modal-head [aria-label="閉じる"]').click()
  await game(a).waitFor()
  await a.close()
  await b.close()
}

try{
  await play()
  await interruptedReplay()
  await skippedThrow()
  await latePoll()
  await lostReply()
  await votes()
  await records()
  await leaveLastBall()
  console.log('bowling online browser: ok'+(wk?' (webkit)':''))
}finally{await f.close()}
