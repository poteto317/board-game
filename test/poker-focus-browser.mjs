import assert from 'node:assert/strict'
import {browser,memberDevice,button,tap,bounds,errors,has,remote,wk} from './mahjong-browser-tools.mjs'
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
  await tap(pack,'弱点分析')
  await ready(pack,'holdem',6)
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
    const observer=new MutationObserver(()=>{
      const view=el.querySelector('button[aria-pressed=false][aria-label="弱点分析"]')
      if(view)view.click()
      const start=el.querySelector('[data-checked="1"] button[aria-label="まとめて練習"]')
      if(start){
        observer.disconnect()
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

try{
  assert.ok(!remote)
  await report(await memberDevice(width,height))
  await exclusions(await memberDevice(width,height))
  await cumulative(await memberDevice(width,height))
  await snapshot(await memberDevice(width,height))
  assert.deepEqual(errors,[])
  console.log('ポーカーの弱点分析 OK',width,wk?'WebKit':'Chrome')
}finally{await browser.close()}
