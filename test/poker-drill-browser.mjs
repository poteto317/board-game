import assert from 'node:assert/strict'
import {browser,memberDevice,button,tap,bounds,errors,has,remote,wk} from './mahjong-browser-tools.mjs'
import {examples,rows} from './poker-history-scenes.mjs'
import {label} from '../lib/daifugo/cards.ts'

const width=has('wide')?1366:has('narrow')?320:390
const height=width===320?660:865
const prefix='banbiyori-poker-v1-drill-'
const faces=el=>el.locator('.df-face').evaluateAll(list=>list.map(n=>n.getAttribute('aria-label')))
const records=p=>p.evaluate(prefix=>Object.fromEntries(Object.entries(testBook).filter(([k])=>!k.startsWith(prefix))),prefix)
const read=(p,i,step)=>p.evaluate(k=>JSON.parse(testBook.getItem(k)),prefix+examples[i].result.id+'-0-'+step)
async function load(p,data=rows){
  await p.evaluate(data=>{for(const r of data)testBook.setItem(r.key,r.value)},data)
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.player-button.personal').waitFor()
}
async function screen(p,tag,el=p.locator('.pk-drill')){
  const sizes=await el.evaluate(e=>[e,...e.querySelectorAll('.pk-pages,.pk-question,.pk-feedback,.pk-compare,.pk-option,.pk-hand')]
    .filter(s=>s.scrollWidth>s.clientWidth+1).map(s=>[s.className,s.clientWidth,s.scrollWidth]))
  assert.deepEqual(sizes,[],tag+' '+JSON.stringify(sizes))
  await bounds(p,'pk-drill-'+width+'-'+tag)
}
async function comparison(quiz,options,exchange=false){
  const grid=quiz.locator('.pk-feedback .pk-compare')
  assert.equal(await grid.locator(':scope > .pk-option').count(),options)
  const columns=await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
  assert.equal(columns,exchange||width<=565?1:options,'comparison columns should match the options and type of hand')
}
async function hints(p,on){
  await p.evaluate(on=>{
    const key='banbiyori-hints'
    localStorage.setItem(key,on?'on':'off')
    dispatchEvent(new StorageEvent('storage',{key,storageArea:localStorage}))
  },on)
}
function controls(p){
  const quiz=p.locator('.pk-drill')
  const question=step=>quiz.locator('.pk-question[data-step="'+step+'"]').waitFor()
  const feedback=type=>quiz.locator('.pk-feedback[data-verdict="'+type+'"]').waitFor()
  const answer=async(type)=>{
    await tap(quiz,'答える')
    await feedback(type)
  }
  const close=async()=>{
    await tap(quiz,'閉じる')
    await quiz.waitFor({state:'detached'})
  }
  return {quiz,question,feedback,answer,close}
}

async function brokenProgress(p){
  const {quiz,question,feedback}=controls(p)
  const damaged=prefix+examples[7].result.id+'-0-1'
  await load(p,[...rows,{key:damaged,value:'broken'}])
  await tap(p,'対戦成績')
  await p.locator('.result-game.poker').click()
  await tap(p.locator('.past-game.poker').last(),'次の一手')
  await question(1)
  await tap(quiz,'答えを見る')
  await feedback('reveal')
  assert.match(await quiz.innerText(),/練習結果を保存できません/)
  await tap(quiz,'まとめを見る')
  const summary=await quiz.locator('.pk-round-result').innerText()
  assert.match(summary,/0.*1問/)
  assert.match(summary,/練習結果を保存できません/)
  assert.equal(await p.evaluate(k=>testBook.getItem(k),damaged),'broken')
  await tap(quiz,'練習を終える')
}

async function history(p){
  await brokenProgress(p)
  await load(p)
  await tap(p,'対戦成績')
  await p.locator('.result-game.poker').click()
  const past=p.locator('.past-game.poker'),view=p.locator('.pk-replay:not(.pk-drill)')
  await past.last().waitFor()
  const {quiz,question,feedback,answer,close}=controls(p)
  const before=await records(p)
  const start=i=>tap(past.nth(i),'次の一手')
  assert.equal(await button(past,'次の一手').count(),6)
  await start(2)
  await quiz.getByText(/悪手候補はありません/).waitFor()
  await close()
  await start(0)
  await question(24)
  // A settings change or save re-renders Results with a new object for
  // the same score. It must not restart the scan of this entire hand.
  await p.evaluate(id=>{
    const tape=testBook.getItem('banbiyori-poker-v1-replay-'+id)
    const parse=JSON.parse
    let reads=0
    JSON.parse=(value,revive)=>{
      if(value===tape)reads++
      return parse(value,revive)
    }
    window.finishReadCount=()=>{JSON.parse=parse;return reads}
  },examples[0].result.id)
  assert.equal(await quiz.locator('.pk-option').count(),0)
  assert.equal(await quiz.locator('.pk-seat').count(),6)
  assert.deepEqual(await faces(quiz.locator('.pk-hand')),examples[0].hand.map(label))
  assert.ok(await button(quiz,'答える').isDisabled())
  assert.equal(await quiz.locator('[data-action=raise]').count(),0)
  assert.match(await quiz.locator('[data-action=call]').innerText(),/全額.*980/)
  await screen(p,'all-in')
  assert.ok(await button(quiz,'答える').evaluate(b=>b.getBoundingClientRect().bottom<=innerHeight),
    'the main decision must fit a six-seat table on the initial screen')
  await tap(quiz,'ヒント')
  const clue=quiz.locator('.pk-clue')
  assert.doesNotMatch(await clue.innerText(),/コール|フォールド|実際|CPUの提案|正解/)
  await hints(p,false)
  await clue.waitFor({state:'detached'})
  assert.equal(await button(quiz,'ヒント').count(),0)
  await hints(p,true)
  await tap(quiz,'フォールド')
  await answer('repeat')
  await comparison(quiz,3)
  assert.match(await quiz.innerText(),/実際の手.*|実戦の手/)
  await screen(p,'repeat')
  await tap(quiz,'もう一度')
  await question(24)
  assert.ok(await button(quiz,'答える').isDisabled())
  await quiz.locator('[data-action=call]').click()
  await answer('best')
  assert.match(await quiz.innerText(),/ロイヤルフラッシュ/)
  assert.equal((await read(p,0,24)).last,'miss')
  assert.equal((await read(p,0,24)).repaired,1)
  assert.equal(await p.evaluate(()=>window.finishReadCount()),0,'a save must not restart analysis')
  await tap(quiz,'次の問題')
  await question(12)
  assert.equal(await quiz.locator('.pk-pages').evaluate(el=>el.scrollTop),0)
  assert.equal(await clue.count(),0)
  await tap(quiz,'ベット')
  const amount=quiz.getByLabel('ベットの合計',{exact:true})
  await tap(quiz,'全額')
  assert.equal(await amount.inputValue(),'980')
  await amount.fill('9999')
  assert.ok(await button(quiz,'答える').isDisabled())
  await amount.fill('５９')
  await screen(p,'custom')
  await answer('also')
  assert.match(await quiz.innerText(),/別解/)
  assert.equal((await read(p,0,12)).last,'solo')
  await tap(quiz,'もう一度')
  await tap(quiz,'ベット')
  await tap(quiz,'全額')
  await answer('best')
  assert.match(await quiz.locator('.pk-option').last().innerText(),/980/)
  assert.equal((await read(p,0,12)).solo,1)
  await tap(quiz,'次の問題')
  await question(18)
  await tap(quiz,'答えを見る')
  await feedback('reveal')
  await comparison(quiz,2)
  await tap(quiz,'もう一度')
  await tap(quiz,'ベット')
  await tap(quiz,'半ポット')
  await answer('best')
  assert.equal((await read(p,0,18)).last,'reveal')
  assert.equal((await read(p,0,18)).repaired,1)
  await tap(quiz,'次の問題')
  await question(4)
  assert.equal(await faces(quiz.locator('.pk-board')).then(s=>s.length),0)
  await tap(quiz,'ヒント')
  await tap(quiz,'レイズ')
  await tap(quiz,'半ポット')
  await answer('best')
  assert.equal((await read(p,0,4)).last,'hint')
  await tap(quiz,'まとめを見る')
  assert.match(await quiz.locator('.pk-round-result').innerText(),/2.*4問/)
  await screen(p,'summary')
  await tap(quiz,'要復習だけもう一度')
  await question(24)
  await quiz.locator('[data-action=call]').click()
  await answer('best')
  assert.equal((await read(p,0,24)).solo,1)
  await tap(quiz,'次の問題')
  await question(18)
  await close()
  assert.equal((await read(p,0,18)).solo,0)
  await tap(past.nth(1),'CPU分析')
  const entry=view.locator('.pk-assessment[data-step="3"]')
  await tap(entry,'この手を解く')
  await question(3)
  const hand=quiz.locator('.pk-hand'),original=examples[1].hand.map(label)
  assert.deepEqual(await faces(quiz),original)
  assert.equal(await quiz.locator('.pk-received,.pk-option').count(),0)
  await tap(quiz,'ヒント')
  assert.doesNotMatch(await clue.innerText(),/替えず|交換しない|実際|CPUの提案|正解/)
  await screen(p,'exchange')
  for(let i=4;i>=0;i--)await hand.locator('button').nth(i).click()
  assert.equal(await hand.locator('[aria-pressed=true]').count(),5)
  await answer('repeat')
  await comparison(quiz,3,true)
  await screen(p,'exchange-result')
  await tap(quiz,'もう一度')
  await tap(quiz,'答えを見る')
  await comparison(quiz,2,true)
  await tap(quiz,'もう一度')
  assert.equal(await hand.locator('[aria-pressed=true]').count(),0)
  await answer('best')
  assert.match(await quiz.innerText(),/ロイヤルフラッシュ/)
  await p.keyboard.press('Escape')
  await quiz.waitFor({state:'detached'})
  await entry.waitFor()
  await tap(view,'閉じる')

  // Cancel the scheduled grader synchronously, before it can write.
  await start(1)
  await question(3)
  const previous=await read(p,1,3)
  await button(quiz,'答える').evaluate(b=>{
    const d=b.closest('dialog')
    b.click()
    d.querySelector('[aria-label="閉じる"]').click()
  })
  await quiz.waitFor({state:'detached'})
  await start(1)
  await question(3)
  assert.deepEqual(await read(p,1,3),previous)
  await hand.locator('button').first().click()
  await hand.locator('button').first().click()
  await answer('best')
  await tap(quiz,'次の問題')
  await question(2)
  await tap(quiz,'答えを見る')
  await tap(quiz,'次の問題')
  await question(5)
  assert.deepEqual(await faces(hand),examples[1].after.map(label))
  await close()
  assert.deepEqual(await records(p),before)

  // The active book reports a conflict after accepting the local write.
  await p.evaluate(()=>{
    const request=window.fetch
    window.fetch=async(url,init)=>{
      if(url==='/api/player'&&init?.body&&JSON.parse(init.body).op==='save'){
        return Response.json({saved:[false]},{status:409})
      }
      return request(url,init)
    }
  })
  await start(0)
  await question(24)
  await tap(quiz,'答えを見る')
  await quiz.getByText(/練習結果を保存できません/).waitFor()
  await tap(quiz,'もう一度')
  await quiz.locator('[data-action=call]').click()
  await answer('best')
  await quiz.getByText(/練習結果を保存できません/).waitFor()
  await tap(quiz,'次の問題')
  await question(12)
  await close()
  assert.deepEqual(await records(p),before)
}

try{
  assert.ok(!remote,'local member fixture only')
  await history(await memberDevice(width,height))
  assert.deepEqual(errors,[])
  console.log('ポーカーの履歴、出題・金額と交換・採点・訂正・進捗・競合・元の手順 OK',width,wk?'WebKit':'Chrome')
}finally{await browser.close()}
