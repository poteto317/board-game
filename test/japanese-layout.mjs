import {assertLobbyGames} from './lobby-games.mjs'
import { chromium,webkit,devices } from 'playwright-core'
import assert from 'node:assert/strict'
const url=process.argv[2]||'http://127.0.0.1:8820/'
const wk=process.argv[3]==='webkit'
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const p=await browser.newPage({...wk?devices['iPhone 13']:{},viewport:{width:390,height:844},locale:'ja-JP',deviceScaleFactor:1,hasTouch:true})
p.setDefaultTimeout(12000)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
if(wk&&url.startsWith('https:'))await p.route(url+'**',async route=>route.fulfill({response:await route.fetch()}))
const tap=async i=>p.locator('[data-idx="'+i+'"]').click()
const btn=async s=>p.getByRole('button',{name:s,exact:true}).click()
async function shot(name){
  await p.waitForTimeout(350)
  await p.screenshot({path:'work/'+(wk?'ios-':'qa-')+name+'.png',fullPage:true})
  const info=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight,
    [...document.querySelectorAll('button,small,.tray,.seat')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+3).map(e=>e.textContent.slice(0,20)).slice(0,2)])
  console.log(name,info)
  assert.equal(info[0],info[2])
}
async function home(){
  await btn('ホーム')
  if(await p.locator('dialog[open] .primary').count())await p.locator('dialog[open] .primary').click()
  await p.locator('.lobby').waitFor()
}
async function wide(n){
  if(wk)return
  await p.setViewportSize({width:1360,height:860})
  await shot('wide-'+n)
  await p.setViewportSize({width:390,height:844})
}
try{
  await p.goto(url,{waitUntil:'domcontentloaded'})
  await p.waitForFunction(()=>typeof window.banbiyoriBack==='function'&&[...document.images].every(img=>img.complete&&img.naturalWidth>0))
  await assertLobbyGames(p)
  await shot('home')
  await wide('home')
  if(!wk){
    for(const [width,height] of [[320,640],[768,1000],[844,390],[412,820],[390,844]]){
      await p.setViewportSize({width,height})
      await shot('home-'+width)
    }
  }
  await btn('将棋')
  await p.locator('.mode:not(.online)').click()
  await shot('shogi')
  await wide('shogi')
  for(const i of [56,47,24,33,64,16])await tap(i)
  await shot('promotion')
  await btn('成る')
  await p.locator('[data-idx="16"] .koma.red').waitFor()
  await tap(6);await tap(16)
  await p.locator('.tray.mine [data-drop=b]').click()
  await shot('drops')
  await tap(40)
  await p.getByText('5手',{exact:true}).waitFor()
  await btn('盤を反転')
  assert.equal(await p.locator('.cell').first().getAttribute('data-idx'),'80')
  await btn('一手戻す')
  assert.equal(await p.locator('.tray.mine [data-drop=b]').count(),1)
  await shot('rotate')
  await home()
  await btn('囲碁')
  await shot('options')
  await btn('19路')
  await p.locator('.mode:not(.online)').click()
  await tap(60)
  assert.equal(await p.locator('.aim').count(),1)
  await shot('19')
  await btn('ここに打つ')
  await tap(300);await tap(300)
  await p.getByText('2手',{exact:true}).waitFor()
  await home()
  await btn('囲碁');await btn('9路')
  await p.locator('.mode:not(.online)').click()
  for(const i of [1,0,9,79,2,71,10,78,19,69])await tap(i)
  assert.equal(await p.locator('[data-idx="0"] .stone').count(),0)
  await shot('go')
  await btn('パス');await btn('パスして地を確認')
  await tap(69)
  await shot('review')
  await wide('review')
  await tap(69)
  await btn('黒がこの結果に同意')
  await btn('白がこの結果に同意')
  await shot('result')
  await btn('もう一度遊ぶ')
  assert.equal(await p.locator('.cell').count(),81)
  await p.locator('.pass').click();await p.locator('.pass').click()
  await btn('対局を再開')
  await p.getByText('白の番',{exact:true}).waitFor()
  assert.deepEqual(errors,[])
  console.log('local Japanese games PASS')
}catch(e){
  console.log(errors,(await p.locator('body').innerText({timeout:500}).catch(()=>'-')).slice(0,250))
  await p.screenshot({path:'work/failed.png'}).catch(()=>{})
  throw e
}finally{await browser.close()}
