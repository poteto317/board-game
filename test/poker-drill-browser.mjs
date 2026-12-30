import assert from 'node:assert/strict'
import {browser,device,memberDevice,button,tap,bounds,errors,has,remote,wk} from './mahjong-browser-tools.mjs'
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
  const {quiz,close}=controls(p)
  const damaged=prefix+examples[7].result.id+'-0-1'
  await load(p,[...rows,{key:damaged,value:'broken'}])
  await tap(p,'対戦成績')
  await p.locator('.result-game.poker').click()
  const past=p.locator('.past-game.poker').last()
  async function excluded(){
    await quiz.locator('.pk-question,.pk-warning').first().waitFor()
    assert.equal(await quiz.locator('.pk-question').count(),0)
    assert.match(await quiz.innerText(),/練習記録.*1問.*除外/)
    assert.equal(await p.evaluate(k=>testBook.getItem(k),damaged),'broken')
    await close()
  }
  await tap(past,'次の一手')
  await excluded()
  await tap(past,'CPU分析')
  const review=p.locator('.pk-replay:not(.pk-drill)')
  await tap(review.locator('.pk-assessment[data-step="1"]'),'この手を解く')
  await excluded()
  await tap(review,'閉じる')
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
  await tap(quiz,'ベット')
  await tap(quiz,'半ポット')
  // A duplicate reveal or a submission delivered before React renders
  // feedback belongs to the same visit. Only the first action counts.
  await button(quiz,'答えを見る').evaluate(b=>{
    const answer=b.parentElement.querySelector('.pk-gold')
    b.click()
    b.click()
    answer.click()
  })
  assert.equal((await read(p,0,18)).reveal,1,'duplicate reveal')
  await feedback('reveal')
  await comparison(quiz,2)
  await tap(quiz,'もう一度')
  await tap(quiz,'ベット')
  await tap(quiz,'半ポット')
  await answer('best')
  assert.equal((await read(p,0,18)).solo,0)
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
  await start(0)
  await question(12)
  assert.match(await quiz.innerText(),/1 \/ 3問/)
  assert.match(await quiz.innerText(),/練習記録.*1問.*除外/)
  await close()
  assert.deepEqual(await records(p),before)
}

async function openLibrary(p){
  await tap(p,'次の一手')
  const shelf=p.locator('.drill-dialog.shelf')
  await shelf.waitFor()
  assert.equal(await button(shelf,'ポーカー').count(),1)
  assert.equal(await button(shelf,'リバーシ').count(),1)
  await tap(shelf,'ポーカー')
  return shelf
}

const sampleButton='例題を解く'
const practiceKeys=p=>p.evaluate(()=>Object.keys(localStorage).filter(k=>/drill|poker-v1|result-v1/.test(k)))
async function samples(p){
  await tap(p,'ヘルプ')
  const help=p.locator('dialog[open]').last()
  const guide=await help.innerText()
  assert.match(guide,/ポーカーの次の一手[\s\S]*悪手候補/)
  assert.match(guide,/512回.*別解/)
  assert.match(guide,/ゲスト.*例題.*保存しません/)
  await tap(help,'閉じる')
  const keys=await practiceKeys(p)
  const {quiz,answer,close}=controls(p)
  const shelf=await openLibrary(p)
  const pack=shelf.locator('.pk-pack')
  await pack.waitFor()
  assert.match(await pack.innerText(),/ログイン/)
  await screen(p,'guest',shelf)
  await hints(p,false)
  await tap(pack,sampleButton)
  await quiz.locator('.pk-question').waitFor()
  assert.equal(await button(quiz,'ヒント').count(),0)
  assert.match(await quiz.innerText(),/例題.*保存なし/)
  await quiz.locator('[data-action=call]').click()
  await answer('best')
  await tap(quiz,'まとめを見る')
  await tap(quiz,'練習を終える')
  await tap(shelf,'リバーシ')
  await pack.waitFor({state:'detached'})
  await tap(shelf,'閉じる')
  await p.locator('.game-card.poker').click()
  const menu=p.locator('dialog[open]').last()
  await tap(menu,'次の一手')
  const direct=p.locator('.pk-pack')
  await tap(direct,'5カードドロー')
  await screen(p,'direct',direct)
  await tap(direct,sampleButton)
  await quiz.locator('.pk-question').waitFor()
  assert.equal(await button(quiz,'ヒント').count(),0)
  await tap(quiz,'♣4を交換')
  await screen(p,'sample')
  await answer('best')
  assert.match(await quiz.innerText(),/フルハウス/)
  await close()
  await tap(menu,'閉じる')
  await p.locator('.modes.poker').waitFor()
  await tap(menu,'閉じる')
  assert.deepEqual(await practiceKeys(p),keys)
}

async function partial(p){
  // Two expensive hands ensure that a result is visible between scans.
  const hand=examples[1],other={...hand.result,id:'d'.repeat(32),at:hand.result.at-1}
  await load(p,[...rows.slice(2,4),
    {key:'banbiyori-poker-v1-result-'+other.id,value:JSON.stringify(other)},
    {key:'banbiyori-poker-v1-replay-'+other.id,value:JSON.stringify({...hand,result:other})}])
  await tap(p,'次の一手')
  const shelf=p.locator('.drill-dialog.shelf')
  await shelf.evaluate(dialog=>{
    const listener=new MutationObserver(()=>{
      const start=dialog.querySelector('[data-checked="1"] button[aria-label="練習を始める"]')
      if(start){
        listener.disconnect()
        start.click()
      }
    })
    listener.observe(dialog,{childList:true,attributes:true,subtree:true})
  })
  await tap(shelf,'ポーカー')
  const {quiz,question,close}=controls(p)
  await question(3)
  await shelf.locator('[data-checked="2"]').waitFor()
  assert.match(await quiz.innerText(),/1 \/ 3問/)
  await tap(quiz,'答えを見る')
  await tap(quiz,'次の問題')
  await question(2)
  await tap(quiz,'答えを見る')
  await tap(quiz,'次の問題')
  await question(5)
  assert.match(await quiz.innerText(),/3 \/ 3問/)
  await close()
  await tap(shelf,'閉じる')
  await p.context().close()
}

async function library(p){
  const data=rows.slice()
  for(let i=0;i<3;i++){
    const t=examples[0],result={...t.result,mode:'online',bots:1,at:t.result.at-(i+10)*60000,id:(i+10).toString(16).repeat(32)}
    data.push({key:'banbiyori-poker-v1-result-'+result.id,value:JSON.stringify(result)},
      {key:'banbiyori-poker-v1-replay-'+result.id,value:JSON.stringify({...t,result})})
  }
  await load(p,data)
  const {quiz,question,answer,close}=controls(p)
  const before=await records(p)
  const shelf=await openLibrary(p)
  const pack=shelf.locator('.pk-pack')
  const ready=(variant,checked)=>pack.locator('[data-variant="'+variant+'"][data-checked="'+checked+'"]').waitFor()
  await tap(pack,'5カードドロー')
  await tap(pack,'テキサスホールデム')
  await ready('holdem',8)
  assert.match(await pack.innerText(),/成績のみ.*1件/)
  assert.match(await pack.innerText(),/読み込めない.*1件/)
  assert.match(await pack.innerText(),/未確認.*1件/)
  await screen(p,'library',shelf)
  await tap(pack,'さらに調べる')
  await ready('holdem',9)
  assert.equal(await button(pack,'さらに調べる').count(),0)
  await tap(pack,'5カードドロー')
  await ready('draw',2)
  await tap(pack,sampleButton)
  await quiz.locator('.pk-question').waitFor()
  await tap(quiz,'答えを見る')
  await close()
  assert.deepEqual(await p.evaluate(prefix=>Object.keys(testBook).filter(k=>k.startsWith(prefix)),prefix),[])
  await tap(pack,'練習を始める')
  await question(3)
  assert.match(await quiz.innerText(),/1 \/ 4問/)
  await tap(quiz,'ヒント')
  await answer('best')
  await tap(quiz,'次の問題')
  await question(2)
  await tap(quiz,'答えを見る')
  await close()
  assert.equal((await read(p,1,3)).last,'hint')
  assert.equal((await read(p,1,2)).last,'reveal')
  assert.match(await pack.innerText(),/正解済み\s*1問/)
  assert.match(await pack.innerText(),/未挑戦\s*2問/)
  await tap(pack,'要復習')
  await tap(pack,'練習を始める')
  await question(2)
  assert.match(await quiz.innerText(),/1 \/ 1問/)
  await close()
  await tap(pack,'未正解')
  await tap(pack,'練習を始める')
  await question(2)
  assert.match(await quiz.innerText(),/1 \/ 3問/)
  await close()
  await tap(pack,'全問')
  await tap(pack,'練習を始める')
  await question(3)
  await close()
  await tap(shelf,'閉じる')
  assert.deepEqual(await records(p),before)
  await load(p,[])
  await openLibrary(p)
  await tap(pack,'5カードドロー')
  await ready('draw',2)
  assert.match(await pack.innerText(),/正解済み\s*1問/)
  await tap(shelf,'閉じる')
  await tap(p,'対戦成績')
  await p.locator('.result-game.poker').click()
  await tap(p.locator('.past-game.poker').nth(1),'次の一手')
  await question(3)
  await tap(quiz,'答えを見る')
  await close()
  assert.equal((await read(p,1,3)).hint,1)
  assert.equal((await read(p,1,3)).reveal,1)
  await p.evaluate(()=>sessionStorage.removeItem('test-member-book'))
  await load(p,[])
  await openLibrary(p)
  await tap(pack,'5カードドロー')
  assert.match(await pack.innerText(),/対戦履歴がありません/)
  assert.equal(await button(pack,'練習を始める').count(),0)
  assert.equal(await button(pack,sampleButton).count(),1)
}

try{
  if(!has('history'))await samples(await device(width,height))
  if(!remote&&!has('guest')&&!process.argv.some(v=>v.endsWith('.html'))){
    if(!has('history')){
      await partial(await memberDevice(width,height))
      await library(await memberDevice(width,height))
    }
    await history(await memberDevice(width,height))
  }
  assert.deepEqual(errors,[])
  console.log('ポーカーの次の一手 OK',has('history')?'履歴':remote||has('guest')?'例題':'履歴・出題・採点・訂正・進捗・競合・問題一覧・例題',
    width,wk?'WebKit':'Chrome')
}finally{await browser.close()}
