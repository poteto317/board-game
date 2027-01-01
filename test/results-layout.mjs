import {memberBook} from './member-book.mjs'
import assert from 'node:assert/strict'
import {chromium,webkit,devices} from 'playwright-core'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:390,height:844},hasTouch:true,locale:'ja-JP',deviceScaleFactor:1})
await memberBook(p)
p.setDefaultTimeout(15000)
const errors=[],over=[]
p.on('pageerror',e=>errors.push(e.message))
if(wk&&base.startsWith('https:'))await p.route(base+'**',async r=>r.fulfill({response:await r.fetch()}))
const $=s=>p.locator(s)
const click=s=>$(s).first().click()
const shot=async(name,width=390,height=844)=>{
  await p.setViewportSize({width,height})
  await p.waitForTimeout(280)
  const values=await p.evaluate(()=>[...document.querySelectorAll('dialog[open],.result-game,.result-rate,.result-modes button,.personal-best,th,td,.top-inner,.top nav,.game-card,.result-sum,.past-info,.record-view,.result-overview,.result-scope,.match-actions button,.result-link')].filter(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2).map(e=>[e.className,e.scrollWidth-e.clientWidth]))
  if(values.length)over.push([name,values])
  await p.screenshot({path:'work/book-'+(wk?'ios-':'')+name+'.png',fullPage:true})
}
try{
  await p.goto(base,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>!!window.banbiyoriBack)
  await shot('home')
  if(!wk){
    await shot('home-320',320,640)
    await shot('home-375',375,710)
    await shot('home-411',411,823)
    await shot('home-wide',1360,857)
    await p.setViewportSize({width:390,height:844})
  }
  await click('.results-open')
  await $('.result-empty').waitFor()
  await shot('empty')
  assert.equal(await $('.win-ring b').innerText(),'—')
  await click('.result-book .icon')
  // An isolated browser context is used. No example data is bundled in the game.
  await p.evaluate(()=>{
    const baseTime=Date.now()
    let id=0
    const write=(mode,kind,level,winner,side,ply,reason)=>{
      const key=(++id).toString(16).padStart(32,'0')
      const r={id:key,at:baseTime-id*1900000,kind,mode,winner,side,level,ply,reason}
      if(kind==='go')r.size=13
      testBook.setItem('banbiyori-result-v1-'+key,JSON.stringify(r))
    }
    const levels=['hard','easy','normal']
    const games=['shogi','reversi','go','gomoku','chess']
    const end=['詰み','黒 37 対 白 27','5目半勝ち','五目達成','チェックメイト']
    for(let j=0;j<games.length;j++){
      for(let k=0;k<3;k++)for(let i=0;i<[6,10,8][k];i++){
        const side=i%2
        const winner=i===5&&k!==1?null:i<[2,9,5][k]?side:1-side
        write('cpu',games[j],levels[k],winner,side,55-i*2,end[j])
      }
      for(let i=0;i<6;i++)for(const m of ['shared','online'])write(m,games[j],undefined,i===5?null:i>2?1:0,m==='shared'?0:(i+1)%2,45+i,end[j])
    }
  })
  await p.reload({waitUntil:'domcontentloaded'})
  await click('.results-open')
  await p.getByText('120局',{exact:true}).waitFor()
  await shot('overview')
  await click('.result-game.shogi')
  await p.getByText('24局',{exact:true}).waitFor()
  assert.equal(await $('.win-ring b').innerText(),'72.7%')
  await shot('shogi')
  if(!wk){
    for(const [w,h] of [[320,638],[366,770],[375,810],[412,862],[768,1024],[844,390],[1360,930]])await shot('shogi-'+w,w,h)
    await p.setViewportSize({width:390,height:844})
  }
  assert.equal(await $('.past-game').count(),10)
  await click('.more-records')
  assert.equal(await $('.past-game').count(),20)
  await $('.filter-level select').selectOption('normal')
  assert.equal(await $('.past-game').count(),8)
  await $('.past-game').last().scrollIntoViewIfNeeded()
  await shot('log')
  await click('.result-modes [data-mode="online"]')
  await shot('online')
  await click('.result-modes [data-mode="shared"]')
  await shot('shared')
  await click('.result-book .icon')
  await click('.solo-shortcut');await click('.solo-game.go')
  await shot('options')
  await click('.level.hard')
  if(!wk)await shot('options-320',320,640)
  await click('.start-cpu')
  await click('.match-actions .row .sub:nth-child(2)');await click('dialog .danger')
  await $('.result-link').waitFor()
  await shot('end')
  await click('.result-link')
  await p.getByText('25局',{exact:true}).waitFor()
  assert.equal(await $('.result-game.go').getAttribute('aria-pressed'),'true')
  // The old "Strong" and the new Level 7 have rows of their own.
  assert.equal(await $('.result-table [data-row=hard] td.loss').innerText(),'3')
  assert.equal(await $('.result-table [data-row=i1-6000] td.loss').innerText(),'1')
  await shot('go')
  assert.deepEqual(errors,[])
  console.log('layout issues',JSON.stringify(over))
  assert.deepEqual(over,[])
  console.log('all scopes, per-level numbers, history filters, end screen and settings PASS')
}catch(e){
  console.log(errors,JSON.stringify(over),(await $('body').innerText({timeout:1000}).catch(()=>'-')).slice(-440));throw e
}finally{await browser.close()}
