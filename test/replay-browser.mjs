import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'

const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit'),offline=process.argv.includes('offline')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:375,height:812},deviceScaleFactor:1,hasTouch:true,locale:'ja-JP'})
p.setDefaultTimeout(15000)
const errors=[],api=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('request',r=>{if(new URL(r.url()).pathname==='/api/room')api.push(r.url())})
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const cell=i=>click('.cell.enabled[data-idx="'+i+'"]')
const close=()=>click('.result-book .icon')
const loaded=()=>p.waitForFunction(()=>!!window.banbiyoriBack)
const read=kind=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-cpu-v1-'+k)),kind)
const reload=async()=>{await p.reload({waitUntil:'domcontentloaded'});await loaded()}
async function home(unfinished=false){
  await click('.match-actions .row .sub:last-child')
  if(unfinished)await click('dialog .primary')
  await $('.lobby').waitFor()
}
async function resign(){
  await click('.match-actions .row .sub:nth-child(2)')
  await click('dialog .danger')
  await $('.result-link').waitFor()
}

const practice=kind=>p.evaluate(k=>JSON.parse(localStorage.getItem('banbiyori-practice-v1-'+k)),kind)
const state=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('banbiyori-local-v1')))
const at=async n=>{await p.waitForFunction(n=>document.querySelector('.replay-count b')?.innerText===String(n),n)}
const transport=label=>click('.play-buttons button[aria-label="'+label+'"]')
const exitReplay=()=>click('.replay-dialog>.modal-panel>.modal-head .icon')
const moves={
  reversi:[[19],[18],[17],[9],[1]],
  chess:[[53,45],[12,28],[54,38],[3,39]],
  gomoku:[[112],[127],[111],[126],[113],[128],[114],[129],[110]],
  go:[[1],[0],[9],[79],[10],[71],[],[]],
  shogi:[[56,47],[24,33],[64,16],[4,13],[16,6],[3,11],[6,5],[13,12],[13]]
}
async function makeGame(kind){
  await click('.game-card.'+kind);await click('.mode:not(.online)')
  const positions=[(await state()).pos]
  for(const [i,m] of moves[kind].entries()){
    if(kind==='shogi'&&i===8)await click('.tray.mine [data-drop=g]')
    if(!m.length)await click('.pass')
    for(const point of m)await cell(point)
    if(kind==='shogi'&&i===2)await click('.shogi-choice .primary')
    await p.getByText((i+1)+'手',{exact:true}).first().waitFor()
    positions.push((await state())?.pos)
  }
  if(kind==='go'){
    await click('.cell[data-idx="71"]');await click('.consent');await click('.consent')
  }
  if(kind==='reversi')await resign()
  await $('.instant-replay').waitFor()
  await click('.instant-replay');await at(0)
  await transport('最後の局面');await at(moves[kind].length)
  assert.equal(await $('.position-cpu').isDisabled(),kind!=='reversi')
  if(kind==='go')assert.equal(await $('.replay-dialog .dead-mark').count(),1)
  await exitReplay();await home()
  return positions
}
async function inspect(kind,positions){
  await click('.results-open');await click('[data-mode=shared]');await click('.result-game.'+kind)
  await click('.past-game.'+kind+' .play-record')
  await at(0)
  const steps=moves[kind]
  for(let i=1;i<=steps.length;i++){
    await transport('1手進む');await at(i)
    assert.equal(await $('.replay-dialog .cell.enabled').count(),0)
    if(steps[i-1].length){
      assert.equal(await $('.replay-dialog .cell.last').getAttribute('data-idx'),String(steps[i-1].at(-1)))
    }
  }
  await transport('1手戻る');await at(steps.length-1)
  if(kind==='shogi'){
    assert.equal(await $('.replay-board [data-drop=g]').count(),1)
    await click('.replay-meta .icon')
    assert.equal(await $('.replay-board .cell').first().getAttribute('data-idx'),'80')
  }
  if(kind==='chess'){
    await transport('最初の局面');await at(0)
    await click('.replay-speed')
    await click('.play-toggle')
    await at(1)
    await click('.play-toggle')
    const n=await $('.replay-count b').innerText()
    await p.waitForTimeout(780)
    assert.equal(await $('.replay-count b').innerText(),n)
    await p.keyboard.press('End');await at(steps.length)
    await p.keyboard.press('ArrowLeft');await at(steps.length-1)
    await p.keyboard.press('Home');await at(0)
    await p.keyboard.press('ArrowRight');await at(1)
  }
  await $('.scrubber input').fill('2');await at(2)
  await click('.position-cpu')
  assert.equal(await $('.practice-dialog .side-picker button:first-child').getAttribute('aria-pressed'),'true')
  if(kind==='shogi'){
    await p.keyboard.press('Escape')
    await at(2)
    assert.equal(await $('.result-book').count(),1)
    await click('.position-cpu')
  }
  await click('.level.easy');await click('.start-cpu')
  await $('.match.solo.'+kind).waitFor()
  assert.equal(await $('dialog[open]').count(),0)
  assert.equal(await p.evaluate(()=>document.body.style.overflow),'')
  const before=await practice(kind)
  assert.deepEqual(before.pos,positions[2])
  assert.deepEqual(before.cpu,{human:0,level:'easy'})
  assert.equal(await $('.match-actions .row button').first().isDisabled(),true)
  // Repeating the original chess blunder allows the CPU to mate in one.
  // Choose a legal defence here so there will be a live move to undo.
  for(const target of kind==='chess'?[57,42]:steps[2])await cell(target)
  if(kind==='shogi')await click('.shogi-choice .primary')
  await p.getByText('4手',{exact:true}).first().waitFor()
  await click('.match-actions .row button:first-child')
  assert.deepEqual((await practice(kind)).pos,before.pos)
  assert.deepEqual((await practice(kind)).line.steps,[])
  return before
}

async function replace(kind,old){
  await home(true);await reload();await click('.practice-continue')
  const restored=await practice(kind)
  assert.ok(restored.updated>=old.updated)
  assert.deepEqual(restored,{...old,updated:restored.updated})
  await home(true)
  await click('.results-open');await click('[data-mode=shared]');await click('.result-game.'+kind)
  await click('.play-record')
  await $('.scrubber input').fill('2');await click('.position-cpu')
  await click('.level.normal');await click('.side-picker button:last-child');await click('.start-cpu')
  await click('.replace-practice .sub')
  assert.deepEqual(await practice(kind),restored)
  await click('.start-cpu');await click('.replace-practice .primary')
  await p.getByText('3手',{exact:true}).first().waitFor()
  const current=await practice(kind)
  assert.notEqual(current.id,old.id)
  assert.deepEqual(current.cpu,{human:1,level:'normal'})
  assert.equal(current.line.start.ply,2)
  assert.equal(current.line.steps.length,1)
  assert.equal(current.pos.turn,1)
  assert.equal(await $('.match-actions .row button:first-child').isDisabled(),true)
  console.log(kind,'separate slot, resume, cancel, replace, CPU plays first PASS')
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await loaded()
  if(offline){
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller)
    await p.context().setOffline(true)
    await reload()
  }
  let count=0
  for(const kind of ['chess','gomoku','reversi','go','shogi']){
    await click('.solo-shortcut');await click('.solo-game.'+kind);await click('.start-cpu')
    await home(true)
    const normal=await read(kind)
    const positions=await makeGame(kind)
    await reload()
    const game=await inspect(kind,positions)
    if(kind==='chess')await replace(kind,game)
    await resign()
    assert.equal(await practice(kind),null)
    await click('.instant-replay');await at(2);await exitReplay()
    await click('.result-link')
    assert.equal(await $('[data-mode=practice]').getAttribute('aria-pressed'),'true')
    assert.equal(await $('.result-scope span').innerText(),'1局')
    await click('[data-mode=cpu]')
    assert.equal(await $('.result-scope span').innerText(),'0局')
    await click('[data-mode=shared]');await click('.play-record')
    await at(0);await transport('最後の局面');await at(moves[kind].length)
    await exitReplay();await close()
    assert.deepEqual(await read(kind),normal)
    if(kind==='chess'){
      await click('.change-level')
      assert.equal(await $('.practice-dialog .side-picker button:last-child').getAttribute('aria-pressed'),'true')
      await click('.practice-dialog .level.hard')
      await click('.practice-dialog .start-cpu')
      assert.equal((await practice(kind)).cpu.level,'hard')
    }else await click('.match-actions .primary')
    await p.getByText((kind==='chess'?3:2)+'手',{exact:true}).first().waitFor()
    assert.deepEqual((await practice(kind)).line.start,positions[2])
    await resign();await home()
    count++
    console.log(kind,'shared play, replay through every move, fork, response, undo, separate results and rematch PASS')
  }
  await reload()
  await click('.results-open')
  await click('[data-mode=practice]')
  assert.equal(await $('.result-scope span').innerText(),String(count*2)+'局')
  await click('[data-mode=shared]')
  assert.equal(await $('.result-scope span').innerText(),count+'局')
  assert.deepEqual(errors,[])
  assert.deepEqual(api,[])
  console.log('practice and original results persisted separately PASS',wk?'WebKit':'Chrome',offline?'offline':'online')
}catch(e){
  console.log(errors,(await $('body').innerText({timeout:950}).catch(()=>'-')).slice(-400))
  await p.screenshot({path:'work/replay-error-'+(wk?'wk':'chrome')+'.png'}).catch(()=>{})
  throw e
}finally{await browser.close()}
