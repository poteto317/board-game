import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {standaloneFile} from '../scripts/standalone.mjs'
import {testBrowser,button,wk} from './speed-browser-tools.mjs'

const file=standaloneFile(await readFile('android/AndroidManifest.xml','utf8'))
const url=process.argv.find(arg=>/^https?:/.test(arg))
const {browser,stop}=await testBrowser()
try{
  const failures=[]
  const p=await browser.newPage({viewport:{width:375,height:667},hasTouch:true,offline:!url&&!wk})
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>failures.push(e.message))
  if(!url)await p.route(/^https?:/,route=>{failures.push('unexpected network request');return route.abort()})
  await p.goto(url??pathToFileURL(file).href,{waitUntil:'domcontentloaded'})
  const entry=p.locator('.game-card.memory')
  await entry.click()
  if(!url)assert.equal(await p.locator('.modes.memory :is(.online,.mode-friend):visible').count(),0)
  await p.locator('.modes.memory').getByText('ひとりで遊ぶ',{exact:true}).click()
  await button(p,'ゲーム開始').click()
  const slots=p.locator('.mm-slot')
  await slots.nth(23).waitFor()
  assert.equal(await slots.count(),24)
  await slots.nth(0).tap()
  await slots.nth(1).tap()
  assert.equal(await p.locator('.mm-front').count(),2)
  await p.locator('.mm-front').first().waitFor({state:'detached'})
  await p.locator('.mm-game .modal-head [aria-label="閉じる"]').click()
  await button(p,'終了してホームへ').click()
  await entry.waitFor()
  assert.deepEqual(failures,[])
  console.log('memory',url?'Web':'offline',wk?'WebKit':'Chrome','OK')
}finally{await stop()}
