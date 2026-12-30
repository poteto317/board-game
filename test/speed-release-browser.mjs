// Run after scripts/standalone.mjs or pass a running Web version as the URL.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright-core'
import {standaloneFile} from '../scripts/standalone.mjs'

const args=process.argv.slice(2)
const url=args.find(s=>/^https?:/.test(s))
const wk=args.includes('webkit')
const file=standaloneFile(await readFile('android/AndroidManifest.xml','utf8'))
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const failures=[]
try{
  const page=await browser.newPage({
    viewport:args.includes('wide')?{width:1366,height:768}:{width:375,height:667},
    hasTouch:!args.includes('wide'),offline:!url&&!wk
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>failures.push(e.message))
  // WebKit's offline switch also blocks file: on Windows. Block HTTP(S)
  // independently and fail the test on any attempted network request.
  if(!url)await page.route(/^https?:/,route=>route.abort())
  page.on('request',r=>{if(!url&&/^https?:/.test(r.url()))failures.push('Unexpected network request')})
  const button=name=>page.getByRole('button',{name,exact:true})
  await page.goto(url??pathToFileURL(file).href,{waitUntil:'domcontentloaded'})
  const entry=page.locator('.game-card.speed')
  await entry.waitFor()
  assert.equal(await page.locator('.game-card').count(),16)
  await entry.click()
  const modes=page.locator('.modes.speed')
  assert.equal(await modes.locator('.mode.online:visible').count(),url?2:0)
  assert.equal(await modes.locator('.mode-friend').isVisible(),!!url)
  await modes.getByText('チュートリアル',{exact:true}).click()
  const from=page.locator('.near .sp-card').first()
  await from.click()
  await page.locator('.near .sp-card[aria-pressed=true]').waitFor()
  assert.ok(await button('次へ').isDisabled())
  await page.locator('[data-pile="0"] button').click()
  await button('次へ').click()
  await page.getByText('Kの次はA',{exact:false}).waitFor()
  await page.locator('.sp-lesson .modal-head .icon').last().click()
  await modes.getByText('CPUと対戦',{exact:true}).click()
  await modes.locator('.levels button').first().click()
  await button('試合開始').click()
  await from.waitFor()
  assert.equal(await page.locator('.sp-card').count(),8)
  assert.equal(await page.locator('[data-pile]').count(),2)
  if(args.includes('capture'))await page.screenshot({path:'work/speed-qa/release-'+(url?'web':'pc')+(args.includes('wide')?'-wide':'')+'.png'})
  await button('一時停止').click()
  await button('ホームに戻る').click()
  await entry.waitFor()
  assert.deepEqual(failures,[])
  console.log(url?'Web':'Offline',wk?'WebKit':'Chrome','13 games, lesson, manual placement and CPU OK')
}finally{await browser.close()}
