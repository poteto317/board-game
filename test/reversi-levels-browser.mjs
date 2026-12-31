import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright-core'
import {memberBook,readGame,seedGame} from './member-book.mjs'
import {legal} from '../lib/game.ts'
import {continueCoach,cpuTurn,localTurn,startCoach} from '../lib/local.ts'
import {reversiAt} from '../lib/cpu/reversiLevels.ts'

const wk=process.argv.includes('webkit'),directory=process.argv[2]||'public'
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const origin='http://127.0.0.1:8820/'
const errors=[]
// A lesson against the strongest CPU, which solves these last 14 squares.
function lateLesson(){
  let t=startCoach('reversi',undefined,{...reversiAt(100),human:1})
  while(t.pos.cells.filter(c=>!c).length>14){
    const moves=legal(t.pos),ai=cpuTurn(t)
    t=continueCoach(localTurn(t,{to:moves[(t.pos.ply*7)%moves.length]},ai,ai?'random':undefined))
  }
  assert.ok(cpuTurn(t)&&legal(t.pos).length>1)
  return t
}
async function check(width,fallback){
  const page=await browser.newPage({viewport:{width,height:width<=340?655:850},locale:'ja-JP',hasTouch:width<800,serviceWorkers:'block'})
  page.setDefaultTimeout(9000)
  page.on('pageerror',e=>errors.push(e.message))
  await memberBook(page)
  await page.addInitScript(disabled=>{
    window.strategies=[]
    if(disabled)window.Worker=undefined
    else window.Worker=class extends Worker{
      postMessage(msg,...args){
        if(msg.pos?.kind==='reversi')window.strategies.push(msg.reversiId)
        if(window.oldWorker&&msg.reversiId){
          // Old deployments ignore the new field and can return a legal but wrong move.
          queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data:{to:44}})))
          return
        }
        super.postMessage(msg,...args)
      }
    }
  },fallback)
  await page.route('**/*',async route=>{
    const u=new URL(route.request().url())
    if(u.origin!==new URL(origin).origin)return route.abort()
    const file=u.pathname==='/'?'offline.html':u.pathname.slice(1)
    if(!/^[\w.-]+$/.test(file))return route.abort()
    const type={html:'text/html;charset=utf-8',js:'text/javascript',webp:'image/webp',svg:'image/svg+xml'}[file.split('.').pop()]
    const body=await readFile((file==='offline.html'||file==='cpu-v1.js'?directory:'public')+'/'+file).catch(()=>null)
    return body?route.fulfill({body,contentType:type}):route.abort()
  })
  const $=selector=>page.locator(selector)
  const click=selector=>$(selector).first().click()
  const label=text=>page.getByText(text,{exact:true}).first().waitFor()
  const picker=$('.solo-setup.reversi input[type=range]')
  const value=async n=>assert.equal(await picker.inputValue(),String(n))
  const choose=async n=>{
    await picker.fill(String(n))
    await value(n)
  }
  const shot=async name=>{
    if(process.argv.includes('shots'))await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))))
    if(process.argv.includes('shots'))await page.screenshot({path:'work/rv/'+name+'-'+width+(wk?'-wk':'')+'.png'})
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('html,dialog[open],.solo-setup,.levels,.rv-picker,.match-heading,.match-mode')]
      .some(el=>el.scrollWidth>el.clientWidth+2)),false,'horizontal overflow '+name+' at '+width)
  }
  const config=async(fromHome=false)=>{
    if(fromHome){
      await click('.game-card.reversi')
      assert.match(await $('.cpu-entry').innerText(),/100段階/)
      await click('.cpu-entry')
    }else{
      await click('.solo-shortcut')
      await click('.solo-game.reversi')
    }
    await picker.waitFor()
  }
  const read=type=>readGame(page,'banbiyori-'+type+'-v1-reversi')
  const resign=async()=>{
    await click('.match-actions .row .sub:nth-child(2)')
    await click('dialog .danger')
    await label('投了')
  }
  const resume=async(selector,n)=>{
    await page.reload({waitUntil:'domcontentloaded'})
    await $(selector).first().waitFor()
    assert.ok((await $(selector).first().innerText()).includes('Lv.'+n),'visible level on resume')
    await click(selector)
    await $('.match.solo').waitFor()
    assert.ok((await $('.match-mode').innerText()).includes('Lv.'+n))
  }
  try{
    await page.goto(origin,{waitUntil:'domcontentloaded'})
    await config(true)
    await value(35)
    await label('強さの目安')
    assert.deepEqual(await $('.rv-scale span').allTextContents(),['1','35','70','100'])
    assert.deepEqual(await $('.rv-picker .level').allTextContents(),['やさしいLv.1','ふつうLv.35','強いLv.70','最強Lv.100'])
    assert.equal(await $('.level.normal').getAttribute('aria-pressed'),'true')
    assert.ok(await $('.rv-picker .level').evaluateAll(buttons=>buttons.every(button=>{
      const box=button.getBoundingClientRect()
      return box.width>=44&&box.height>=44&&button.scrollWidth<=button.clientWidth+1&&
        [...button.children].every(child=>child.getBoundingClientRect().height<box.height/2)
    })),'shortcut labels fit on one line, with separate touch targets')
    await shot('picker-default')
    await click('.level.easy');await value(1)
    assert.equal(await $('.rv-minus').isDisabled(),true)
    await click('.rv-plus');await value(2)
    await click('.level.hard');await value(70)
    assert.equal(await $('.level.hard').getAttribute('aria-pressed'),'true')
    await click('.level.master');await value(100)
    assert.equal(await $('.level.hard').getAttribute('aria-pressed'),'false')
    assert.equal(await $('.level.master').getAttribute('aria-pressed'),'true')
    assert.equal(await $('.rv-plus').isDisabled(),true)
    await shot('picker-max')
    await click('.level.normal');await value(35)
    await picker.press('End');await value(100)
    assert.ok(await picker.evaluate(el=>{
      const box=el.getBoundingClientRect(),style=getComputedStyle(el)
      const padding=parseFloat(style.outlineOffset)+parseFloat(style.outlineWidth)
      return box.top-padding>=el.previousElementSibling.getBoundingClientRect().bottom&&
        box.bottom+padding<=el.nextElementSibling.getBoundingClientRect().top
    }),'the keyboard focus ring stays clear of the level buttons and scale')
    assert.equal(await $('.rv-plus').isDisabled(),true)
    await click('.rv-minus');await value(99)
    const box=await picker.boundingBox()
    await page.mouse.click(box.x+box.width*.25,box.y+box.height/2)
    const quarter=Number(await picker.inputValue())
    assert.ok(quarter>=22&&quarter<=30,'slider track reaches the lower quarter')
    await picker.press('ArrowRight')
    await value(quarter+1)
    await choose(42)
    await shot('picker')
    await click('.side-picker button:last-child')
    await click('.start-cpu')
    await label('あなたの番')
    await label('1手')
    assert.deepEqual((await read('cpu')).cpu,{...reversiAt(42),human:1})
    assert.deepEqual(await page.evaluate(()=>window.strategies),fallback?[]:[reversiAt(42).reversiId])
    await shot('match')
    await resume('.solo-continue',42)
    await click('.cell.enabled')
    await label('3手')
    await resign()
    await click('.result-link')
    await $('.past-game').first().waitFor()
    assert.match(await $('.past-game').first().innerText(),/Lv\.42/)
    assert.match(await $('.result-table').innerText(),/Lv\.42/)
    await $('.filter-level select').selectOption(reversiAt(42).reversiId)
    await shot('record')
    await click('.result-book .icon')
    await page.evaluate(()=>{window.oldWorker=true;Math.random=()=>.05})
    await page.getByRole('button',{name:'もう一度遊ぶ'}).click()
    await label('1手')
    assert.deepEqual((await read('cpu')).cpu,{...reversiAt(42),human:1})
    assert.equal((await read('cpu')).pos.last.to,19,'cached Worker triggers a ranked main-thread decision')
    await click('.cell.enabled')
    await label('3手')
    await resign()
    await click('.instant-replay')
    await click('.position-cpu')
    await value(42)
    await choose(64)
    await click('.practice-dialog .start-cpu')
    await $('.match.solo').waitFor()
    await resume('.practice-continue',64)
    assert.equal((await read('practice')).cpu.reversiId,reversiAt(64).reversiId)
    await resign()
    await click('.change-level')
    await value(64)
    await page.reload({waitUntil:'domcontentloaded'})
    await config()
    await value(42)
    await click('.coach-link')
    await value(1)
    await page.reload({waitUntil:'domcontentloaded'})
    await config()
    await choose(73)
    await click('.coach-link')
    await value(73)
    assert.equal(await $('.side-picker button:last-child').getAttribute('aria-pressed'),'true')
    await click('.side-picker button:first-child')
    await choose(18)
    await click('.start-coach')
    await $('.match.coached').waitFor()
    await resume('.coach-continue',18)
    assert.equal((await read('coach')).cpu.reversiId,reversiAt(18).reversiId)
    await resign()
    await click('.change-level')
    await value(18)
    await click('.level.master');await value(100)
    await click('.start-coach')
    await $('.match.coached').waitFor()
    await shot('coach-max')
    assert.match(await $('.match-mode').innerText(),/Lv\.100/)
    const lesson=lateLesson()
    await seedGame(page,'banbiyori-coach-v1-reversi',lesson)
    await resume('.coach-continue',100)
    await label(lesson.pos.ply+1+'手目')
    const solved=await read('coach')
    assert.equal(solved.pos.ply,lesson.pos.ply+1)
    assert.equal(solved.coach.note.method,'endgame','the lesson accepts and explains the solved move')
    await page.reload({waitUntil:'domcontentloaded'})
    await config()
    await choose(99)
    await click('.side-picker button:last-child')
    await click('.start-cpu')
    await label('1手')
    assert.deepEqual((await read('cpu')).cpu,{...reversiAt(99),human:1})
    await label('あなたの番')
    console.log(width,fallback?'fallback':'worker','selection, resume, rematch, history, replay, practice and coaching passed')
  }finally{await page.close()}
}

try{
  await check(390,false)
  await check(320,true)
  if(!wk)await check(1200,false)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
