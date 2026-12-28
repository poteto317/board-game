import assert from 'node:assert/strict'
import {browser,device,memberDevice,button,tap,bounds,errors,has,remote,wk} from './mahjong-browser-tools.mjs'
import {examples,rows} from './poker-history-scenes.mjs'
import {startTry} from '../lib/training/track.ts'

const width=has('wide')?1366:has('narrow')?320:390
const height=width===320?660:865
const prefix='banbiyori-poker-v1-'
const progress=(i,step,...answers)=>({
  key:prefix+'drill-'+examples[i].result.id+'-0-'+step,
  value:JSON.stringify(answers.reduce((t,a,n)=>startTry(t,a,n+1),undefined))
})
const hand=i=>rows.filter(r=>r.key.endsWith(examples[i].result.id))
const data=[...rows,progress(0,24,'solo','miss'),progress(0,12,'solo')]
const records=p=>p.evaluate(()=>Object.fromEntries(Object.entries(testBook).filter(([k])=>!k.includes('-drill-'))))
async function load(p,entries){
  await p.evaluate(items=>{
    for(const key of Object.keys(testBook))testBook.removeItem(key)
    for(const r of items)testBook.setItem(r.key,r.value)
  },entries)
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.player-button.personal').waitFor()
}
const packOf=p=>p.locator('.pk-pack')
const section=(pack,topic)=>pack.locator('[data-topic="'+topic+'"]')
const expanded=pack=>pack.locator('.pk-topic[aria-expanded=true]')
const ready=(pack,variant,checked)=>pack.locator('[data-variant="'+variant+'"][data-checked="'+checked+'"]').waitFor()
const question=(p,n)=>p.locator('.pk-drill .pk-question[data-step="'+n+'"]').waitFor()
async function exit(p){
  await tap(p.locator('.pk-drill'),'閉じる')
  await p.locator('.pk-drill').waitFor({state:'detached'})
}
async function screen(p,tag){
  const sizes=await packOf(p).evaluate(el=>[el,...el.querySelectorAll('button,.pk-focus,.pk-topic-body,.pk-metrics')]
    .filter(s=>s.scrollWidth>s.clientWidth+1).map(s=>[s.className,s.clientWidth,s.scrollWidth]))
  assert.deepEqual(sizes,[],tag+' '+JSON.stringify(sizes))
  await bounds(p,'pk-focus-'+width+'-'+tag)
}
async function study(p){
  await tap(p,'次の一手')
  const shelf=p.locator('.drill-dialog.shelf')
  await tap(shelf,'ポーカー')
  const pack=packOf(p)
  await pack.waitFor()
  assert.equal(await pack.getByRole('button',{name:'弱点分析',exact:true}).count(),1)
  await tap(pack,'弱点分析')
  return pack
}
async function report(p){
  await load(p,data)
  const original=await records(p)
  const pack=await study(p)
  await ready(pack,'holdem',6)
  const total=pack.locator('.pk-focus-summary')
  assert.match(await total.innerText(),/4ハンド[\s\S]*56%[\s\S]*5\s*\/\s*9[\s\S]*67%[\s\S]*2\s*\/\s*3/)
  assert.match(await pack.innerText(),/成績のみ.*1件[\s\S]*読み込めない.*1件/)
  assert.match(await expanded(pack).innerText(),/大きな支払い/)
  const focus=pack.locator('.pk-focus')
  const pressure=section(pack,'pressure'),middle=section(pack,'middle')
  assert.match(await pressure.innerText(),/再挑戦 1問/)
  assert.match(await pressure.innerText(),/33%[\s\S]*1\s*\/\s*3[\s\S]*50%[\s\S]*1\s*\/\s*2/)
  assert.doesNotMatch(await focus.evaluate(n=>n.textContent+[...n.querySelectorAll('[aria-label]')].map(b=>b.ariaLabel).join()),
    /ロイヤル|フォールド|980|[♣♠♥♦]|実際の手|CPUの提案/)
  assert.equal(await focus.locator('.df-face,.pk-pattern').count(),0)
  // A save or switching between the views must not replay the hands.
  await p.evaluate(ids=>{
    const tapes=ids.map(id=>testBook.getItem('banbiyori-poker-v1-replay-'+id))
    const parse=JSON.parse
    const reads=[0,0,0]
    JSON.parse=(s,r)=>{
      const i=tapes.indexOf(s)
      if(i>=0)reads[i]++
      return parse(s,r)
    }
    window.stopCounting=()=>{JSON.parse=parse;return reads}
  },[0,5,6].map(i=>examples[i].result.id))
  await screen(p,'study')
  await tap(pack,'練習問題')
  assert.equal(await pack.locator('.pk-sets').count(),1)
  await tap(pack,'要復習')
  await p.evaluate(key=>{
    const sample=testBook.getItem(key),parse=JSON.parse
    let reads=0
    JSON.parse=(s,revive)=>{if(s===sample)reads++;return parse(s,revive)}
    window.endMeasure=()=>{JSON.parse=parse;return reads}
  },progress(0,24).key)
  await tap(pack,'弱点分析')
  await ready(pack,'holdem',6)
  await pressure.waitFor()
  assert.equal(await p.evaluate(()=>window.endMeasure()),1,'only parse practice entries in the visible view')
  await tap(pack,'練習問題')
  assert.equal(await button(pack,'要復習').getAttribute('aria-pressed'),'true')
  await tap(pack,'弱点分析')
  await middle.locator('.pk-topic').press('Enter')
  assert.match(await expanded(pack).innerText(),/途中で賭ける判断/)
  assert.match(await middle.innerText(),/参考/)
  assert.equal(await middle.locator('.pk-pattern').count(),0)
  await tap(middle,'重点練習')
  await question(p,18)
  await exit(p)
  await tap(middle,'このテーマの全問')
  await question(p,18)
  const quiz=p.locator('.pk-drill')
  assert.match(await quiz.innerText(),/1 \/ 2問/)
  await exit(p)
  await tap(pack,'まとめて練習')
  await question(p,24)
  assert.match(await quiz.innerText(),/1 \/ 4問/)
  await exit(p)
  await tap(pack,'再挑戦だけ')
  await question(p,24)
  assert.match(await quiz.innerText(),/1 \/ 1問/)
  await tap(quiz,'フォールド')
  await tap(quiz,'答える')
  await tap(quiz,'もう一度')
  await question(p,24)
  await quiz.locator('[data-action=call]').click()
  await tap(quiz,'答える')
  await tap(quiz,'まとめを見る')
  await tap(quiz,'練習を終える')
  await pressure.locator('.pk-topic').click()
  assert.match(await pressure.innerText(),/再挑戦 1問/)
  assert.match(await pressure.innerText(),/訂正 1回/)
  assert.match(await total.innerText(),/50%[\s\S]*2\s*\/\s*4/)
  await tap(pressure,'重点練習')
  await question(p,24)
  await quiz.locator('[data-action=call]').click()
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback').waitFor()
  await exit(p)
  assert.match(await expanded(pack).innerText(),/大きな支払い/)
  assert.match(await pressure.innerText(),/自力で解決 1問/)
  assert.match(await total.innerText(),/60%[\s\S]*3\s*\/\s*5/)
  assert.equal(await button(pack,'再挑戦だけ').count(),0)
  assert.doesNotMatch(await focus.locator('.pk-topic').first().innerText(),/大きな支払い/)
  await tap(pressure,'おさらい')
  await question(p,24)
  await exit(p)
  // Each open restores that question once. Neither grading, saving nor
  // switching views should rescan any of the hands.
  assert.deepEqual(await p.evaluate(()=>window.stopCounting()),[6,0,0])
  await tap(pack,'5カードドロー')
  await ready(pack,'draw',2)
  assert.match(await total.innerText(),/2ハンド[\s\S]*100%[\s\S]*4\s*\/\s*4[\s\S]*未実施/)
  const exchange=section(pack,'exchange')
  await exchange.locator('.pk-topic').click()
  await tap(exchange,'重点練習')
  await question(p,3)
  await tap(quiz,'ヒント')
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback[data-verdict=best]').waitFor()
  await exit(p)
  assert.match(await exchange.innerText(),/再挑戦 1問/)
  assert.match(await exchange.innerText(),/ヒント正解 1回/)
  await exchange.scrollIntoViewIfNeeded()
  await screen(p,'exchange')
  await tap(pack,'再挑戦だけ')
  await question(p,3)
  await tap(quiz,'答えを見る')
  await exit(p)
  assert.match(await total.innerText(),/0%[\s\S]*0\s*\/\s*2/)
  assert.match(await exchange.innerText(),/答えを見た 1回/)
  assert.deepEqual(await records(p),original)
  await p.context().close()
}

async function exclusions(p){
  const cases=[
    [hand(2),/自分で選ぶ場面/,'holdem'],
    [hand(5),/悪手候補はありません/,'holdem'],
    [[...hand(3),...hand(4)],/出題に使える手順/,'holdem'],
    [[...hand(7),{...progress(7,1),value:'bad'}],/練習記録.*1問.*除外/,'draw']
  ]
  for(const [items,message,variant] of cases){
    await load(p,items)
    const pack=await study(p)
    await ready(pack,variant,items.filter(i=>i.key.includes('-result-')).length)
    assert.match(await pack.innerText(),message)
    assert.doesNotMatch(await pack.innerText(),/解決済み|自力で解決|おさらい|NaN/)
    assert.equal(await button(pack,'重点練習').count(),0)
    assert.equal(await button(pack,'例題を解く').count(),1)
  }
  assert.match(await packOf(p).locator('.pk-focus-summary').innerText(),/100%[\s\S]*1\s*\/\s*1[\s\S]*未実施/)
  const pack=packOf(p)
  await tap(pack,'練習問題')
  assert.equal(await button(pack,'練習を始める').count(),0)
  assert.match(await pack.innerText(),/練習記録.*1問.*除外/)
  assert.doesNotMatch(await pack.innerText(),/悪手候補はありません|未挑戦 1問/)
  await load(p,[...hand(1),...hand(7),{...progress(7,1),value:'bad'}])
  await study(p)
  await ready(pack,'draw',2)
  await tap(pack,'練習問題')
  await tap(pack,'全問')
  assert.match(await button(pack,'練習を始める').innerText(),/3問/)
  assert.match(await pack.innerText(),/練習記録.*1問.*除外/)
  await p.context().close()
}

async function combined(p){
  for(const mode of ['まとめて練習','再挑戦だけ']){
    await load(p,data)
    const pack=await study(p)
    await ready(pack,'holdem',6)
    assert.match(await expanded(pack).innerText(),/大きな支払い/)
    await tap(pack,mode)
    await question(p,24)
    const quiz=p.locator('.pk-drill')
    await quiz.locator('[data-action=call]').click()
    await tap(quiz,'答える')
    await quiz.locator('.pk-feedback').waitFor()
    await exit(p)
    assert.doesNotMatch(await pack.locator('.pk-topic').first().innerText(),/大きな支払い/)
    assert.match(await expanded(pack).innerText(),/大きな支払い/,mode)
  }
  await p.context().close()
}

async function cumulative(p){
  const entries=rows.slice()
  for(let i=0;i<19;i++){
    const t=examples[0],result={...t.result,mode:'online',bots:1,at:t.result.at-(i+10)*60000,id:i.toString(16).padStart(32,'f')}
    entries.push({key:prefix+'result-'+result.id,value:JSON.stringify(result)},
      {key:prefix+'replay-'+result.id,value:JSON.stringify({...t,result})})
  }
  await load(p,entries)
  const pack=await study(p)
  await ready(pack,'holdem',8)
  assert.match(await pack.innerText(),/暫定/)
  assert.match(await pack.innerText(),/未確認 17件/)
  const middle=section(pack,'middle')
  await middle.locator('.pk-topic').click()
  assert.match(await middle.locator('.pk-pattern').innerText(),/3ハンド/)
  await tap(pack,'さらに調べる')
  await ready(pack,'holdem',16)
  await tap(pack,'練習問題')
  await tap(pack,'弱点分析')
  assert.match(await expanded(pack).innerText(),/途中で賭ける判断/)
  assert.match(await pack.innerText(),/未確認 9件/)
  await tap(pack,'残りをすべて調べる')
  await ready(pack,'holdem',25)
  assert.doesNotMatch(await pack.innerText(),/未確認|暫定/)
  assert.match(await middle.locator('.pk-pattern').innerText(),/20ハンド/)
  await middle.scrollIntoViewIfNeeded()
  await screen(p,'multiple')
  await tap(middle,'重点練習')
  await question(p,12)
  assert.match(await p.locator('.pk-drill').innerText(),/1 \/ 5問/)
  await exit(p)
  await tap(pack,'5カードドロー')
  await tap(pack,'テキサスホールデム')
  await tap(pack,'5カードドロー')
  await ready(pack,'draw',2)
  assert.match(await pack.locator('.pk-focus-summary').innerText(),/2ハンド/)
  await p.context().close()
}

async function snapshot(p){
  await load(p,[...hand(0),...hand(6)])
  await tap(p,'次の一手')
  const shelf=p.locator('.drill-dialog.shelf')
  await shelf.evaluate(el=>{
    // The test must be able to start practice between two publications.
    // Give each analysis yield its own scheduling slice on fast machines.
    const now=performance.now.bind(performance)
    let time=now()
    performance.now=()=>time=Math.max(time+9,now())
    const observer=new MutationObserver(()=>{
      const view=el.querySelector('button[aria-pressed=false][aria-label="弱点分析"]')
      if(view)view.click()
      const start=el.querySelector('[data-checked="1"] button[aria-label="まとめて練習"]')
      if(start){
        observer.disconnect()
        delete performance.now
        start.click()
      }
    })
    observer.observe(el,{childList:true,attributes:true,subtree:true})
  })
  await tap(shelf,'ポーカー')
  const pack=packOf(p)
  await ready(pack,'holdem',2)
  await p.locator('.pk-drill .pk-question').waitFor()
  assert.match(await p.locator('.pk-drill').innerText(),/1 \/ 4問/)
  await exit(p)
  assert.match(await button(pack,'まとめて練習').innerText(),/5問/)
  await p.context().close()
}

async function home(p){
  await tap(p,'弱点分析')
  const shelf=p.locator('.weakness-dialog')
  await shelf.waitFor()
  assert.equal(await shelf.locator('.result-game.poker').count(),1)
  await tap(shelf,'ポーカー')
  await shelf.locator('.pk-focus,.pk-example').first().waitFor()
  assert.equal(await shelf.locator('.trend-tabs,.training-about').count(),0)
  return shelf
}
async function viaMenu(p){
  await p.locator('.game-card.poker').click()
  const menu=p.locator('.modes.poker')
  await menu.waitFor()
  assert.equal(await menu.locator('.mode-list button').count(),5)
  await bounds(p,'pk-focus-'+width+'-menu')
  await tap(menu,'弱点分析')
  const shelf=p.locator('.weakness-dialog')
  await shelf.locator('.result-game.poker[aria-pressed=true]').waitFor()
  return shelf
}
async function entrances(p){
  await load(p,data)
  const shelf=await home(p)
  const pack=packOf(p)
  await ready(pack,'holdem',6)
  await screen(p,'home')
  await tap(shelf,'チェス')
  await tap(shelf,'改善グラフ')
  assert.equal(await button(shelf,'ポーカー').count(),0)
  await tap(shelf,'今日の練習')
  assert.equal(await button(shelf,'ポーカー').count(),0)
  await tap(shelf,'弱点と練習')
  await tap(shelf,'ポーカー')
  await ready(pack,'holdem',6)
  await tap(shelf,'閉じる')
  await viaMenu(p)
  await ready(pack,'holdem',6)
  await tap(section(pack,'pressure'),'重点練習')
  await question(p,24)
  await exit(p)
  await tap(shelf,'閉じる')
  await p.locator('.modes.poker').waitFor()
  await tap(p.locator('dialog[open]').last(),'閉じる')
  await tap(p,'対戦成績')
  const results=p.locator('.result-book')
  await tap(results,'ポーカー')
  await bounds(p,'pk-focus-'+width+'-results')
  await tap(results,'弱点分析')
  await ready(pack,'holdem',6)
  await tap(shelf,'閉じる')
  await results.locator('.result-game.poker[aria-pressed=true]').waitFor()
  await load(p,[...hand(0),...hand(1)].map(r=>r.key.endsWith(examples[1].result.id)?
    {...r,value:r.value.replace(String(examples[1].result.at),String(examples[0].result.at+20))}:r))
  await home(p)
  await ready(pack,'draw',1)
  assert.match(await pack.locator('.pk-focus-summary').innerText(),/1ハンド[\s\S]*3\s*\/\s*3/)
  await p.context().close()
}

async function guest(p){
  await tap(p,'ヘルプ')
  const dialog=p.locator('dialog[open]').last()
  const guide=await dialog.innerText()
  assert.match(guide,/ポーカーの弱点分析/)
  const section=guide.split('ポーカーの弱点分析')[1].split('大富豪の始め方')[0]
  assert.match(section,/ハンド数.*直近の練習結果.*おすすめ順/)
  assert.match(guide,/ポーカー.*直近10局.*改善グラフ.*今日の練習.*対象外/)
  assert.match(guide,/重点練習.*5問/)
  await tap(dialog,'閉じる')
  const stored=()=>p.evaluate(()=>Object.keys(localStorage).filter(k=>/poker|drill|result|focus/.test(k)))
  assert.deepEqual(await stored(),[])
  const shelf=await home(p)
  const pack=packOf(p)
  assert.match(await pack.innerText(),/ログイン/)
  assert.equal(await pack.locator('.pk-focus-summary,.pk-category').count(),0)
  await screen(p,'guest')
  const quiz=p.locator('.pk-drill')
  await tap(pack,'例題を解く')
  await quiz.locator('[data-action=call]').click()
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback[data-verdict=best]').waitFor()
  await exit(p)
  await tap(shelf,'閉じる')
  await viaMenu(p)
  await tap(pack,'5カードドロー')
  await tap(pack,'例題を解く')
  await tap(quiz,'♣4を交換')
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback[data-verdict=best]').waitFor()
  await exit(p)
  await tap(shelf,'閉じる')
  await tap(p.locator('.modes.poker'),'遊び方')
  assert.match(await p.locator('.pk-guide').innerText(),/弱点分析[\s\S]*自力正解/)
  await tap(p.locator('.pk-guide'),'閉じる')
  assert.deepEqual(await stored(),[])
  await p.context().close()
}

async function retrySave(p){
  await load(p,data)
  await p.evaluate(()=>{window.failTestSave=true})
  await home(p)
  const pack=packOf(p)
  await ready(pack,'holdem',6)
  await tap(section(pack,'pressure'),'重点練習')
  await question(p,24)
  const quiz=p.locator('.pk-drill')
  await tap(quiz,'答えを見る')
  await quiz.locator('.pk-feedback').waitFor()
  await exit(p)
  await pack.getByText(/保存できていません.*暫定/).waitFor()
  assert.equal(await p.evaluate(k=>JSON.parse(testBook.getItem(k)).reveal,progress(0,24).key),0)
  await p.evaluate(()=>{window.failTestSave=false})
  await pack.locator('.pk-focus [role=status]').waitFor({state:'detached'})
  assert.equal(await p.evaluate(k=>JSON.parse(testBook.getItem(k)).reveal,progress(0,24).key),1)
  await p.context().close()
}

try{
  const member=!remote&&!has('guest')&&!process.argv.some(a=>a.endsWith('.html'))
  if(!has('pack')){
    if(member){
      await entrances(await memberDevice(width,height))
      await retrySave(await memberDevice(width,height))
    }
    await guest(await device(width,height))
  }
  if(member){
    await report(await memberDevice(width,height))
    await combined(await memberDevice(width,height))
    await exclusions(await memberDevice(width,height))
    await cumulative(await memberDevice(width,height))
    await snapshot(await memberDevice(width,height))
  }
  assert.deepEqual(errors,[])
  console.log('ポーカーの弱点分析 OK',width,wk?'WebKit':'Chrome')
}finally{await browser.close()}
