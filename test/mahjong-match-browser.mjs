import assert from 'node:assert/strict'
import {browser,wk,button,tap,bounds,device,errors} from './mahjong-browser-tools.mjs'
import {replay} from '../lib/mahjong/record.ts'
import {validMahjongRecord,storageKey} from '../lib/mahjong/validation.ts'

try{
  const p=await device(390,844)
  await tap(p,'麻雀')
  await p.locator('dialog .cpu-entry').click()
  await tap(p,'強い')
  await tap(p,'対局を始める')
  const end=p.locator('.mj-finish')
  const hint=button(p,'ヒント')
  for(let i=0;i<100;i++){
    await end.or(hint).first().waitFor({timeout:22000})
    if(await end.isVisible())break
    if(!await hint.isEnabled())console.log('Waiting for concurrent CPU responses',i)
    await hint.click()
    await p.locator('.mj-advice').waitFor()
    const action=await p.locator('.mj-advice b').innerText()
    assert.ok(await p.locator('.mj-actions button.is-hint,.mj-rack button.is-hint:enabled').count(),action)
    const suggestion=p.locator('.mj-actions button.is-hint')
    if(!await suggestion.count()){
      await p.locator('.mj-rack button.is-hint').first().press('Enter')
    }
    if(await suggestion.count())await suggestion.first().press('Enter')
    else await button(p,'この牌を切る').press('Enter')
    await p.locator('.mj-advice').waitFor({state:'detached'})
  }
  await end.waitFor()
  assert.equal(await p.locator('.mj-tally li').count(),4)
  assert.equal(await p.locator('.mj-warning').count(),0)
  const entries=await p.evaluate(key=>Object.keys(localStorage).filter(k=>k.startsWith(key))
    .map(k=>JSON.parse(localStorage.getItem(k))),storageKey('result-'))
  assert.equal(entries.length,1)
  const [row]=entries
  assert.ok(validMahjongRecord(row))
  assert.equal(row.quit,undefined)
  const log=row.logs[0]
  const r=replay(log,log.steps.length)
  assert.ok(r.result)
  assert.deepEqual(r.points,row.points)
  assert.equal(row.points.reduce((a,b)=>a+b,0),100000)
  await bounds(p,'final')
  await tap(p,'牌譜と分析')
  const d=p.locator('dialog[open]').last()
  await d.locator('.mj-review').waitFor()
  await tap(d,'この局の結果')
  await d.locator('.mj-tally').waitFor()
  assert.equal(await d.locator('.mj-tally').innerText(),await end.locator('.mj-tally').innerText())
  await tap(d,'最初の手')
  await d.locator('select[aria-label="手牌を見る席"]').selectOption('2')
  assert.equal(await d.locator('.mj-rack .mj-face').count(),13)
  await tap(d,'閉じる')
  await tap(end,'対戦成績')
  await d.locator('.record-view.mahjong').waitFor()
  assert.equal(await d.locator('.past-game.mahjong').count(),1)
  await tap(d,'閉じる')
  await tap(p,'もう一度遊ぶ')
  await p.locator('.mj-rack button').first().waitFor()
  assert.equal(await p.locator('.mj-river .mj-face').count(),0)
  const id=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).id,storageKey('cpu'))
  assert.notEqual(row.id,id)
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','complete game with hints, review, stored result and rematch',r.result.reason,log.steps.length)
}finally{await browser.close()}
