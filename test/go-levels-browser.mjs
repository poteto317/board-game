import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright-core'
import {memberBook,readGame} from './member-book.mjs'
import {goAt} from '../lib/cpu/goLevels.ts'
import {localResult} from '../lib/results.ts'
import {localTurn,start,surrender} from '../lib/local.ts'
import {packGame} from '../lib/player/suspended.ts'

const wk=process.argv.includes('webkit'),directory=process.argv[2]||'public'
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const origin='http://127.0.0.1:8824/'
const errors=[]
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
        if(msg.pos?.kind==='go')window.strategies.push(msg.goId??msg.level)
        if(window.oldWorker&&msg.goId){
          // A cached worker ignores the new field: a legal move without the ID.
          queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data:{to:0}})))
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
  const picker=$('.solo-setup.go input[type=range]')
  const value=async n=>assert.equal(await picker.inputValue(),String(n))
  const choose=async n=>{await picker.fill(String(n));await value(n)}
  const shot=async name=>{
    if(process.argv.includes('shots'))await page.screenshot({path:'work/go/'+name+'-'+width+(wk?'-wk':'')+'.png'})
    assert.equal(await page.evaluate(()=>[...document.querySelectorAll('html,dialog[open],.solo-setup,.levels,.rv-picker,.match-heading,.match-mode')]
      .some(el=>el.scrollWidth>el.clientWidth+2)),false,'horizontal overflow '+name+' at '+width)
  }
  const read=type=>readGame(page,'banbiyori-'+type+'-v1-go')
  const config=async()=>{
    await click('.solo-shortcut')
    await click('.solo-game.go')
    await picker.waitFor()
  }
  const begin=async game=>{
    await page.evaluate(([game,cpu])=>{
      testBook.setItem('banbiyori-cpu-v1-go',game)
      testBook.setItem('banbiyori-settings-v1-go',cpu)
    },[packGame(game),JSON.stringify(game.cpu)])
    await page.reload({waitUntil:'domcontentloaded'})
  }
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
  // Answer on any free point: the reply of the CPU is not fixed.
  const move=async type=>{
    const {pos}=await read(type)
    await click('.cell[data-idx="'+pos.cells.findLastIndex(c=>!c)+'"]')
  }
  try{
    await page.goto(origin,{waitUntil:'domcontentloaded'})
    await click('.game-card.go')
    assert.match(await $('.cpu-entry').innerText(),/10段階/)
    await click('.cpu-entry')
    await picker.waitFor()
    await value(4)
    assert.deepEqual(await $('.rv-scale span').allTextContents(),['1','4','7','10'])
    assert.deepEqual(await $('.rv-picker .level').allTextContents(),['やさしいLv.1','ふつうLv.4','強いLv.7','最強Lv.10'])
    assert.match(await $('.rv-readout output').innerText(),/4\s*\/ 10/)
    assert.equal(await $('.rv-picker').getAttribute('aria-label'),'囲碁のCPUの強さ')
    await page.waitForTimeout(400) // the dialog scales up as it opens
    // The last frames of that animation are still a fraction too small.
    const small=await $('.rv-picker .level,.rv-step button').evaluateAll(buttons=>buttons.flatMap(b=>{
      const {width,height}=b.getBoundingClientRect()
      return width>=43.9&&height>=43.9&&b.scrollWidth<=b.clientWidth+1?[]:[[b.className,width,height,b.scrollWidth,b.clientWidth]]
    }))
    assert.deepEqual(small,[],'touch targets')
    await shot('picker')
    for(const [name,n] of [['easy',1],['hard',7],['master',10],['normal',4]]){
      await click('.level.'+name)
      await value(n)
      assert.equal(await $('.level.'+name).getAttribute('aria-pressed'),'true')
      assert.equal(await $('.rv-minus').isDisabled(),n===1)
      assert.equal(await $('.rv-plus').isDisabled(),n===10)
    }
    await click('.rv-plus');await value(5)
    assert.equal(await $('.level[aria-pressed=true]').count(),0)
    await click('.rv-minus');await value(4)
    await picker.press('End');await value(10)
    await picker.press('ArrowLeft');await value(9)

    // As Black, the CPU opens. Every new level must reach the engine.
    assert.deepEqual(await $('.sizes button').allInnerTexts(),['9路','13路','19路'])
    await choose(6)
    await click('.side-picker button:last-child')
    await click('.start-cpu')
    await label('あなたの番')
    await label('1手')
    assert.deepEqual((await read('cpu')).cpu,{...goAt(6),human:1})
    assert.deepEqual(await page.evaluate(()=>window.strategies),fallback?[]:[goAt(6).goId])
    await shot('match')
    await resume('.solo-continue',6)
    await move('cpu')
    await label('3手')
    await resign()
    await click('.result-link')
    await $('.past-game').first().waitFor()
    assert.match(await $('.past-game').first().innerText(),/Lv\.6/)
    assert.deepEqual(await $('.result-table tbody th').allInnerTexts().then(list=>list.map(s=>s.trim())),['Lv.6'])
    await $('.filter-level select').selectOption(goAt(6).goId)
    assert.equal(await $('.past-game').count(),1)
    await shot('record')
    await click('.result-book .icon')

    await page.evaluate(()=>{window.oldWorker=true})
    await page.getByRole('button',{name:'もう一度遊ぶ'}).click()
    await label('1手')
    const again=await read('cpu')
    assert.deepEqual(again.cpu,{...goAt(6),human:1})
    assert.notEqual(again.pos.last.to,0,'the page replaces the reply of an old worker')
    await move('cpu')
    await label('3手')
    await resign()
    await click('.instant-replay')
    await click('.position-cpu')
    await value(6)
    await choose(3)
    await click('.practice-dialog .start-cpu')
    await $('.match.solo').waitFor()
    await resume('.practice-continue',3)
    assert.equal((await read('practice')).cpu.goId,goAt(3).goId)
    await resign()
    await click('.change-level')
    await value(3)

    // Lessons start at the first level unless a choice was made just before.
    await page.reload({waitUntil:'domcontentloaded'})
    await config()
    await value(6)
    await click('.coach-link')
    await value(1)
    await page.reload({waitUntil:'domcontentloaded'})
    await config()
    await click('.level.master')
    const size=n=>page.getByRole('button',{name:n+'路',exact:true})
    const chosen=async n=>assert.equal(await size(n).getAttribute('aria-pressed'),'true','board '+n)
    const lines=width===320?19:13
    await size(lines).click()
    await click('.coach-link')
    await value(10)
    await chosen(lines)
    assert.equal(await $('.side-picker button:last-child').getAttribute('aria-pressed'),'true')
    await click('.start-coach')
    await $('.match.coached').waitFor()
    await label('1手目')
    assert.equal((await read('coach')).coach.note.method,'goReply')
    assert.equal(await $('.cell').count(),lines*lines)
    await shot('coach')
    await resume('.coach-continue',10)
    assert.equal(await $('.cell').count(),lines*lines)
    // Another lesson keeps the board too, and a lesson from the start page
    // begins with the smallest one.
    await resign()
    await click('.change-level')
    await value(10)
    await chosen(lines)
    await size(lines===13?19:13).click()
    await click('dialog .modal-head .icon')
    await click('.game-card.go')
    await chosen(9)
    await click('.coach-entry')
    await value(1)
    await chosen(9)
    await page.reload({waitUntil:'domcontentloaded'})

    // Records from before the levels continue as Lv.4. The overview keeps
    // the shared rows and names the game of a numbered level.
    const old=localResult(surrender(localTurn(start('go',undefined,{level:'normal',human:0}),{to:40})))
    await page.evaluate(([k,v])=>testBook.setItem(k,v),['banbiyori-result-v1-'+old.id,JSON.stringify(old)])
    await page.reload({waitUntil:'domcontentloaded'})
    await click('.results-open')
    await $('.result-game.all').click()
    const rows=await $('.result-table tbody th').allInnerTexts().then(list=>list.map(s=>s.trim()))
    assert.deepEqual(rows,['やさしい','ふつう','強い','囲碁 Lv.6'])
    await $('.result-game.go').click()
    assert.deepEqual(await $('.result-table tbody th').allInnerTexts().then(list=>list.map(s=>s.trim())),['Lv.4','Lv.6'])
    await shot('overview')

    // The old "Strong" left the ranking. Its game goes on, its results keep a
    // row of their own, and choosing again leads to the new Level 7.
    await begin(localTurn(start('go',13,{level:'hard',human:0}),{to:42}))
    const unfinished='.solo-continue:not(.coach-continue):not(.practice-continue)'
    assert.match(await $(unfinished).first().innerText(),/旧CPU #1/)
    await click(unfinished)
    await $('.match.solo').waitFor()
    assert.match(await $('.match-mode').innerText(),/旧CPU #1/)
    await label('2手')
    assert.deepEqual((await read('cpu')).cpu,{level:'hard',human:0})
    await resign()
    await click('.result-link')
    assert.ok((await $('.result-table tbody th').allInnerTexts()).some(s=>s.trim()==='旧CPU #1'))
    await shot('retired-record')
    await click('.result-book .icon')
    await click('.change-level')
    assert.match(await $('.rv-readout').innerText(),/旧CPU #1/)
    await shot('retired')
    await page.getByRole('button',{name:'レベルを選び直す'}).click()
    await value(7)
    assert.equal(await $('.level.hard').getAttribute('aria-pressed'),'true')
    console.log(width,fallback?'fallback':'worker','selection, resume, rematch, history, practice, coaching and older records passed')
  }finally{await page.close()}
}

try{
  await check(390,false)
  await check(320,true)
  if(!wk)await check(1200,false)
  assert.deepEqual(errors,[])
}finally{await browser.close()}
