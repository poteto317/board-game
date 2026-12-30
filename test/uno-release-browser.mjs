// Run after scripts/shell.mjs and scripts/standalone.mjs.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import {testBrowser} from './speed-browser-tools.mjs'
import {standaloneFile} from '../scripts/standalone.mjs'

const args=process.argv.slice(2)
const wk=args.includes('webkit')
const file=standaloneFile(await readFile('android/AndroidManifest.xml','utf8'))
const {browser,stop}=await testBrowser()
const failures=[]
try{
  const page=await browser.newPage({
    viewport:args.includes('wide')?{width:1366,height:768}:{width:375,height:667},
    hasTouch:!args.includes('wide'),offline:!wk
  })
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>failures.push(e.message))
  await page.route(/^https?:/,route=>route.abort())
  page.on('request',r=>{if(/^https?:/.test(r.url()))failures.push('Unexpected network request: '+r.url())})
  await page.goto(pathToFileURL(file).href,{waitUntil:'domcontentloaded'})
  const entry=page.locator('.game-card.uno')
  await entry.waitFor()
  assert.equal(await page.locator('.game-card').count(),16)
  await entry.click()
  const modes=page.locator('.modes.uno')
  assert.equal(await modes.locator('.mode.online:visible').count(),0)
  assert.equal(await modes.locator('.mode-friend').isVisible(),false)
  await modes.getByText('チュートリアル',{exact:true}).click()
  await page.locator('.uno-card-btn[data-playable=true]').first().click()
  await page.locator('.uno-actions .primary').click()
  await page.getByRole('button',{name:'次のステップへ'}).waitFor()
  await page.locator('.uno-dialog .modal-head [aria-label="閉じる"]').click()
  await modes.getByText('CPUと対戦',{exact:true}).click()
  await page.getByRole('button',{name:'ゲーム開始'}).click()
  await page.locator('.uno-table').waitFor()
  assert.ok(await page.locator('.uno-card-btn').count()>=7)
  assert.deepEqual(failures,[])
  console.log('Offline',wk?'WebKit':'Chrome','UNO 16 games, tutorial and CPU OK')
}finally{
  await stop()
}
