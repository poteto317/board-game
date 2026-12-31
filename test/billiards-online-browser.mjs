// node --experimental-strip-types test/billiards-online-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const game=p=>p.locator('.game-card.billiards')
const choose=(p,name)=>p.locator('.modes.billiards').getByText(name,{exact:true})
const shootButton=p=>p.locator('.bl-controls .primary')
const layout=async p=>(await p.locator('.bl-ball').evaluateAll(els=>els.map(e=>e.dataset.ball+' '+e.getAttribute('transform')))).join()
const sameAs=(p,want)=>p.waitForFunction(want=>[...document.querySelectorAll('.bl-ball')]
  .map(e=>e.dataset.ball+' '+e.getAttribute('transform')).join()===want,want)
const capture=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/billiards-qa/'+name+(wk?'-wk':'')+'.png'}):null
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
  for(const p of [a,b])await p.locator('.bl-table').waitFor()
  return code
}
async function resign(p){
  await button(p,'投了').click()
  await button(p,'投了する').click()
}
const resume=p=>p.locator('.resumes button').filter({hasText:'ビリヤード'}).first()

async function play(){
  const sent=[]
  const a=await f.device(null,390,844,{motion:true,after:async data=>{if(data.op==='move')sent.push(data.move)}})
  const b=await f.device(null,844,390)
  const code=await numbered(a,b)
  assert.equal(await shootButton(b).isDisabled(),true)
  const rack=await layout(a)
  const ball=await a.locator('.bl-ball[data-ball="0"]').boundingBox()
  const x=ball.x+ball.width/2,y=ball.y+ball.height/2
  await a.mouse.move(x,y)
  await a.mouse.down()
  await a.mouse.move(x+64,y-25)
  // Release at a new position with no intervening move. The server must
  // get the vertical, full power stroke exactly once, even after native up.
  await a.locator('.bl-table').dispatchEvent('pointerup',{
    pointerType:'mouse',pointerId:1,isPrimary:true,button:0,buttons:0,clientX:x,clientY:55
  })
  await a.mouse.up()
  await a.getByText('球が動いています').waitFor()
  assert.equal(await shootButton(a).isDisabled(),true)
  await a.getByText('球が動いています').waitFor({state:'detached'})
  assert.equal((await desk(code)).match.shots,1)
  const after=await layout(a)
  assert.notEqual(after,rack)
  await sameAs(b,after)
  assert.deepEqual(sent,[{dx:1,dy:0,power:100}])
  await capture(a,'online')
  // Leaving and returning shows the same table without replaying the shot.
  await a.locator('.bl-game .modal-head [aria-label="閉じる"]').click()
  await button(a,'ホームに戻る').click()
  await resume(a).click()
  await sameAs(a,after)
  assert.equal(await a.getByText('球が動いています').count(),0)
  await a.close()
  await b.close()
}

const changed=(p,from)=>p.waitForFunction(from=>[...document.querySelectorAll('.bl-ball')]
  .map(e=>e.dataset.ball+' '+e.getAttribute('transform')).join()!==from,from)

// A poll answered before the shot but delivered after it must not rewind.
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
  const rack=await layout(a)
  armed=true
  await held.promise
  await shootButton(a).click()
  await changed(a,rack)
  const after=await layout(a)
  late.resolve()
  await wait(2000)
  assert.equal(await layout(a),after)
  assert.equal((await desk(code)).match.shots,1)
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
  const rack=await layout(a)
  await shootButton(a).click()
  await changed(a,rack)
  await sameAs(b,await layout(a))
  assert.ok(dropped)
  assert.equal((await desk(code)).match.shots,1)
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

async function leaveWinningShot(){
  const a=await f.device(null,390,844,{motion:true}),b=await f.device()
  const code=await numbered(a,b)
  const state=await desk(code)
  const balls=Array(16).fill(null)
  balls[0]={x:500,y:400}
  balls[8]={x:500,y:120}
  balls[12]={x:900,y:400}
  Object.assign(state.match,{balls,groups:['solid','stripe'],shots:1})
  await f.db.prepare('UPDATE rooms SET state=?,revision=revision+1 WHERE code=?').bind(JSON.stringify(state),code).run()
  await a.waitForFunction(()=>document.querySelectorAll('.bl-ball').length===3)
  await shootButton(a).click()
  await a.getByText('球が動いています').waitFor()
  assert.equal((await desk(code)).game.outcome.winner,0)
  await a.locator('.bl-game .modal-head [aria-label="閉じる"]').click()
  await game(a).waitFor()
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

try{
  await play()
  await latePoll()
  await lostReply()
  await votes()
  await records()
  await leaveWinningShot()
  console.log('billiards online browser: ok'+(wk?' (webkit)':''))
}finally{await f.close()}
