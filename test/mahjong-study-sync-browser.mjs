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
  await first.evaluate(k=>{
    const write=Storage.prototype.setItem
    Storage.prototype.setItem=function(name,value){
      if(name===k&&window.full)throw new DOMException('full','QuotaExceededError')
      write.call(this,name,value)
    }
    window.full=true
  },key)
  await solve(first,0)
  await first.locator('.mj-shelf .result-warning').waitFor()
  await solve(second,1)
  await first.locator('.mj-goal progress[value="2"]').waitFor()
  await first.evaluate(()=>{window.full=false})
  await solve(first,2)
  for(const p of [first,second])await p.locator('.mj-achieved').waitFor()
  const saved=await second.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  assert.equal(saved.attempts.length,3)
  assert.equal(new Set(saved.attempts.map(a=>a.id)).size,3)
  assert.equal(saved.days[0].slots.filter(s=>s.solved).length,3)
  await first.reload({waitUntil:'domcontentloaded'})
  await first.locator('.daily-open').filter({hasText:/達成/}).waitFor()
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','3/3 after quota failure, concurrent tabs and reload')
}finally{await browser.close()}
