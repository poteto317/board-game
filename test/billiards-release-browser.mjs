// node --experimental-strip-types test/billiards-release-browser.mjs [webkit]
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {standaloneFile} from '../scripts/standalone.mjs'
import {testBrowser,wk} from './speed-browser-tools.mjs'

const file=standaloneFile(readFileSync('android/AndroidManifest.xml','utf8'))
const {browser,stop}=await testBrowser()
try{
  const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'})
  const page=await context.newPage(),errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // WebKit cannot open a local file while offline; block the network instead.
  if(!wk)await context.setOffline(true)
  await page.route(/^https?:/,route=>{errors.push('unexpected network request');return route.abort()})
  await page.goto(pathToFileURL(resolve(file)).href,{waitUntil:'domcontentloaded'})
  await page.locator('.game-card.billiards').click()
  await page.locator('.modes.billiards').getByRole('button',{name:'チュートリアル'}).click()
  const ball=await page.locator('.bl-ball[data-ball="0"]').boundingBox()
  const x=ball.x+ball.width/2,y=ball.y+ball.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+80,y-120,{steps:5})
  await page.mouse.up()
  await page.getByText('練習クリア！').waitFor()
  assert.deepEqual(errors,[])
  console.log('billiards release browser: ok'+(wk?' (webkit)':''))
}finally{await stop()}
