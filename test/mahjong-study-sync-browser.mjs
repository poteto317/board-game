import assert from 'node:assert/strict'
import {browser,device,tap,errors,url,wk,remote} from './mahjong-browser-tools.mjs'

assert.ok(!remote,'Use the local test server')
const key='banbiyori-mj-v1-study'
async function open(page){
  await page.locator('.daily-open').click()
  const d=page.locator('dialog[open]').last()
  await d.locator('.mj-goal').or(d.getByRole('button',{name:'麻雀',exact:true})).first().waitFor()
  if(!await d.locator('.mj-goal').isVisible())await tap(d,'麻雀')
  await page.locator('.mj-problem-row').nth(2).waitFor()
}
async function solve(page,index){
  const dialog=page.locator('dialog[open]').last()
  await dialog.locator('.mj-problem-row').nth(index).click()
  await tap(dialog,'ヒント')
  await dialog.locator('.mj-quiz .mj-rack .is-hint').first().click()
  await tap(dialog,'答える')
  await dialog.locator('.mj-feedback.good').waitFor()
  await tap(dialog,'練習に戻る')
}
try{
  const first=await device()
  await open(first)
  await tap(first.locator('dialog[open]').last(),'3問')
  const second=await first.context().newPage()
  second.setDefaultTimeout(10500)
  second.on('pageerror',e=>errors.push(e.message))
  await second.goto(url,{waitUntil:'domcontentloaded'})
  await open(second)
  // No guest study data or goal can cross into another tab, even on a
  // browser that would accept writes. A quota failure is also harmless.
  await first.evaluate(k=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(name,value){
      if(name===k)throw new DOMException('full','QuotaExceededError')
      write.call(this,name,value)
    }
  },key)
  await solve(first,0)
  await first.locator('.mj-goal progress[value="1"]').waitFor()
  await second.locator('.mj-goal progress[value="0"]').waitFor()
  await solve(second,1)
  await solve(first,1)
  await solve(first,2)
  await first.locator('.mj-achieved').waitFor()
  await second.locator('.mj-goal progress[value="1"]').waitFor()
  for(const p of [first,second]){
    assert.equal(await p.locator('.mj-shelf .result-warning').count(),0)
    assert.equal(await p.evaluate(k=>localStorage.getItem(k),key),null)
    await p.reload({waitUntil:'domcontentloaded'})
    await open(p)
    await p.locator('.mj-goal progress[value="0"]').waitFor()
  }
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','separate guest goals, answers and progress cleared on reload')
}finally{await browser.close()}
