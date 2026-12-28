import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {browser,tap,errors,url} from './mahjong-browser-tools.mjs'
import {profileHeader} from '../lib/player/identity.ts'
import {examples} from './poker-history-scenes.mjs'
import {replay} from '../lib/poker/replay.ts'

// Local Wrangler only. As in player-flow, exercise the real player API,
// including two tabs that load the same revision before either answers.
assert.equal(url,'http://127.0.0.1:8820/')
const origin=new URL(url).origin
const at=Date.now()
const tables=examples.slice(0,2).map((t,i)=>{
  const result={...t.result,at:at-i,mode:'online',bots:t.result.count-2}
  const tape={...t,result,seat:1,dealer:(t.dealer+1)%result.count,shown:[t.shown.at(-1),...t.shown.slice(0,-1)]}
  assert.ok(replay(tape,result))
  return tape
})
const rows=tables.flatMap(t=>['result','replay'].map(k=>({
  key:'banbiyori-poker-v1-'+k+'-'+t.result.id,revision:0,value:JSON.stringify(k==='result'?t.result:t)
})))

async function account(){
  const ctx=await browser.newContext({locale:'ja-JP',serviceWorkers:'block',viewport:{width:390,height:844},
    extraHTTPHeaders:{'oai-authenticated-user-id':'test-'+randomUUID(),'oai-authenticated-user-email':'test@example.invalid'}})
  await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort())
  const {tag}=await (await ctx.request.get(url+'api/player')).json()
  async function send(data){
    const response=await ctx.request.post(url+'api/player',{headers:{Origin:origin,[profileHeader]:tag},data})
    assert.equal(response.status(),200)
    return response.json()
  }
  await send({op:'start',name:'つばめ'})
  assert.deepEqual((await send({op:'save',entries:rows})).saved,[true,true,true,true])
  async function open(){
    const p=await ctx.newPage()
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(19000)
    await p.addInitScript(()=>localStorage.setItem('banbiyori-player-mode','on'))
    await p.goto(url,{waitUntil:'domcontentloaded'})
    await p.locator('.player-button.personal').waitFor()
    await tap(p,'対戦成績')
    await p.locator('.result-game.poker').click()
    await p.locator('button[data-mode=online]').click()
    await p.locator('.past-game.poker').last().waitFor()
    return p
  }
  return {open,ctx,tag,load:async()=>(await send({op:'load'})).entries}
}

async function solve(p,index,move,single=false){
  const past=p.locator('.past-game.poker').nth(index)
  if(single){
    await tap(past,'CPU分析')
    await tap(p.locator('.pk-assessment[data-step="24"]'),'この手を解く')
  }else await tap(past,'次の一手')
  const quiz=p.locator('.pk-drill')
  await quiz.locator('.pk-question').waitFor()
  assert.equal(await quiz.locator('.pk-seat').nth(1).getAttribute('data-you'),'true')
  if(move)await quiz.locator('[data-action='+move+']').click()
  const sent=p.waitForResponse(r=>r.url()===url+'api/player'&&r.request().postDataJSON()?.op==='save')
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback').waitFor()
  return (await sent).status()
}

async function inspect(p){
  await tap(p.locator('.result-book'),'弱点分析')
  const pack=p.locator('.weakness-dialog .pk-pack')
  await pack.locator('[data-variant=holdem][data-checked="1"]').waitFor()
  assert.match(await pack.locator('.pk-focus-summary').innerText(),/1ハンド[\s\S]*4\s*\/\s*4/)
  return pack
}
async function scoped(p,blocked){
  const pack=await inspect(p)
  const summary=pack.locator('.pk-focus-summary')
  if(blocked){
    assert.match(await pack.innerText(),/練習記録.*1問.*除外/)
    assert.equal(await pack.locator('[data-topic=pressure]').count(),0)
    assert.match(await pack.locator('.pk-focus-other').innerText(),/大きな支払い/)
    assert.match(await summary.innerText(),/未実施/)
  }else{
    assert.match(await summary.innerText(),/100%[\s\S]*1\s*\/\s*1/)
    assert.equal(await pack.locator('[data-topic=pressure]').count(),1)
  }
  await tap(pack,'5カードドロー')
  await pack.locator('[data-variant=draw][data-checked="1"]').waitFor()
  assert.match(await summary.innerText(),/3\s*\/\s*3[\s\S]*100%[\s\S]*1\s*\/\s*1/)
}

// Render the two readers with one optimistic record. Hold its conflicting
// response until both components are on screen, without exposing any
// test entry point or accounts in the application build.
async function lateConflict({ctx,tag},other=false,earlier=false){
  const {build}=await import('esbuild')
  const p=await ctx.newPage()
  p.on('pageerror',e=>errors.push(e.message))
  const t=tables[0],result={...t.result,at:t.result.at-10}
  const tape={...t,result}
  assert.ok(replay(tape,result))
  await p.route(url+'focus-fixture',r=>r.fulfill({contentType:'text/html',body:'<div id="root"></div>'}))
  await p.goto(url+'focus-fixture')
  const request=Promise.withResolvers(),resume=Promise.withResolvers()
  const priorKey='banbiyori-poker-v1-replay-'+examples[5].result.id
  await p.route(url+'api/player',async r=>{
    if(earlier&&r.request().postDataJSON().entries[0].key===priorKey){
      return r.fulfill({status:409,json:{saved:[false]}})
    }
    const response=await r.fetch()
    request.resolve(response.status())
    await resume.promise
    await r.fulfill({response})
  })
  const bundle=await build({stdin:{contents:`
    import {createRoot} from 'react-dom/client'
    import {openBook,activeBook} from './lib/player/book'
    import {HandDrill} from './app/poker/Drill'
    import {PokerPack} from './app/poker/Pack'
    const tape=${JSON.stringify(tape)}
    const good=${JSON.stringify(examples[5])}
    openBook({tag:${JSON.stringify(tag)},name:'テスト'},[
      ...(${other}?[
        {key:'banbiyori-poker-v1-result-'+good.result.id,value:JSON.stringify(good.result),revision:1},
        ...(${earlier}?[]:[{key:'banbiyori-poker-v1-replay-'+good.result.id,value:JSON.stringify(good),revision:1}])
      ]:[]),
      {key:'banbiyori-poker-v1-replay-'+tape.result.id,value:JSON.stringify(tape),revision:1}
    ])
    async function start(){
      if(${earlier}){
        activeBook().write('${priorKey}',JSON.stringify(good))
        await activeBook().flush()
      }
      activeBook().write('banbiyori-poker-v1-result-'+tape.result.id,JSON.stringify(tape.result))
      createRoot(document.getElementById('root')).render(<><PokerPack focus/><PokerPack/><HandDrill record={tape.result} close={()=>{}}/></>)
    }
    start()
  `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',
    define:{'process.env.NODE_ENV':'"production"'}})
  await p.addScriptTag({content:bundle.outputFiles[0].text})
  try{
    await p.locator('.pk-question').waitFor()
    await p.locator('.pk-focus-summary').waitFor()
    await p.locator('.pk-sets').waitFor()
    if(other)await p.locator('.pk-pack').last().locator('[data-checked="2"]').waitFor()
    assert.match(await p.locator('.pk-focus').innerText(),/同期中.*暫定/)
    assert.equal(await request.promise,409)
  }finally{resume.resolve()}
  await p.locator('.pk-drill [role=alert]').waitFor()
  assert.match(await p.locator('.pk-drill').innerText(),/対戦記録の同期が競合/)
  assert.doesNotMatch(await p.locator('.pk-drill').innerText(),/悪手候補はありません/)
  const count=earlier?2:1
  assert.match(await p.locator('.pk-focus').innerText(),new RegExp('同期の競合で'+count+'ハンド'))
  assert.equal(await p.locator('.pk-category,.pk-question,.pk-sets').count(),0)
  assert.equal(await p.locator('.pk-focus-summary').count(),other&&!earlier?1:0)
  for(const scan of await p.locator('.pk-pack .pk-scan').all()){
    assert.match(await scan.innerText(),new RegExp('同期の競合 '+count+'件'))
  }
  await p.close()
}

// The first tab records a reveal while the second tab still has the old
// revision. Keep its conflicting reply in flight as a new round starts.
async function duringRound({open,load},phase='next'){
  const first=await open(),second=await open()
  const quiz=second.locator('.pk-drill')
  for(const p of [first,second]){
    await tap(p.locator('.past-game.poker').first(),'CPU分析')
    await tap(p.locator('.pk-assessment[data-step="18"]'),'この手を解く')
    await p.locator('.pk-drill .pk-question[data-step="18"]').waitFor()
  }
  const saved=first.waitForResponse(r=>r.url()===url+'api/player'&&r.request().postDataJSON()?.op==='save')
  await tap(first.locator('.pk-drill'),'答えを見る')
  assert.equal((await saved).status(),200)
  const sent=Promise.withResolvers(),release=Promise.withResolvers()
  await second.route(url+'api/player',async r=>{
    const response=await r.fetch()
    sent.resolve(response.status())
    await release.promise
    await r.fulfill({response})
  },{times:1})
  try{
    if(phase==='next'){
      await tap(quiz,'ベット')
      await tap(quiz,'半ポット')
      await tap(quiz,'答える')
      await quiz.locator('.pk-feedback[data-verdict=best]').waitFor()
    }else{
      await tap(quiz,'答えを見る')
      await quiz.locator('.pk-feedback[data-verdict=reveal]').waitFor()
    }
    assert.equal(await sent.promise,409)
    await tap(quiz,'閉じる')
    await tap(second.locator('.pk-replay:not(.pk-drill)'),'閉じる')
    const pack=await inspect(second)
    if(phase==='next'){
      const group=pack.locator('[data-topic="middle"]')
      await group.locator('.pk-topic').click()
      await tap(group,'このテーマの全問')
      await quiz.locator('.pk-question[data-step="12"]').waitFor()
      assert.match(await quiz.innerText(),/1 \/ 2問/)
    }else{
      await tap(pack,'再挑戦だけ')
      await quiz.locator('.pk-question[data-step="18"]').waitFor()
      if(phase==='grading')await holdGrading(quiz)
    }
  }finally{release.resolve()}
  await second.waitForFunction(()=>document.querySelector('.pk-focus')?.textContent.includes('1問を練習とその集計から除外'))
  if(phase==='next'){
    await tap(quiz,'答えを見る')
    await tap(quiz,'次の問題')
    await quiz.getByText('2 / 2問').waitFor()
  }
  assert.equal(await quiz.locator('.pk-question').count(),0,'blocked question at '+phase)
  if(phase==='grading')assert.equal(await second.evaluate(()=>window.gradingCanceled),true)
  assert.match(await quiz.innerText(),/練習記録.*競合.*スキップ/)
  await tap(quiz,'まとめを見る')
  if(phase==='next')assert.match(await quiz.innerText(),/初回正解\s*0\s*\/\s*1問/)
  else{
    assert.match(await quiz.innerText(),/集計対象の回答はありません/)
    assert.doesNotMatch(await quiz.innerText(),/初回正解|要復習だけもう一度/)
  }
  assert.match(await quiz.innerText(),/1問は集計に含めていません/)
  const key='banbiyori-poker-v1-drill-'+tables[0].result.id+'-1-18'
  assert.equal(JSON.parse((await load()).find(r=>r.key===key).value).last,'reveal')
}

// Freeze only the first scheduled slice of CPU grading. Detect cancellation
// without relying on how quickly a particular device runs the simulation.
async function holdGrading(quiz){
  await quiz.locator('[data-action=check]').click()
  await quiz.getByRole('button',{name:'答える',exact:true}).evaluate(button=>{
    const start=window.setTimeout,stop=window.clearTimeout
    let id
    window.setTimeout=(cb,ms,...args)=>{
      if(ms!==0||id!==undefined)return start(cb,ms,...args)
      id=start(cb,60000,...args)
      return id
    }
    try{button.click()}finally{window.setTimeout=start}
    if(id===undefined)throw Error('grader was not scheduled')
    window.clearTimeout=timer=>{
      if(timer===id){
        window.gradingCanceled=true
        window.clearTimeout=stop
      }
      stop(timer)
    }
  })
  await quiz.locator('.pk-question[aria-busy=true]').waitFor()
}

async function duringRetry(phase){
  const user=await account()
  try{await duringRound(user,phase)}finally{await user.ctx.close()}
}

try{
  for(const phase of ['grading','unanswered'])await duringRetry(phase)
  const a=await account(),b=await account()
  const first=await a.open(),second=await a.open()
  assert.equal(await solve(first,0,'call'),200)
  assert.equal(await solve(second,0,'fold',true),409)
  await second.getByText(/練習結果を保存できません/).waitFor()
  const quiz=second.locator('.pk-drill')
  await tap(quiz,'まとめを見る')
  await quiz.locator('.pk-round-result').waitFor()
  assert.equal(await quiz.getByRole('button',{name:'要復習だけもう一度'}).count(),0)
  assert.match(await quiz.innerText(),/初回正解\s*0\s*\/\s*1問/)
  assert.match(await quiz.innerText(),/保存できません/)
  assert.match(await quiz.innerText(),/再出題.*1問.*除外/)
  await tap(quiz,'練習を終える')
  await tap(second.locator('.pk-replay:not(.pk-drill)'),'閉じる')
  assert.equal(await solve(second,1),200)
  await tap(second.locator('.pk-drill'),'閉じる')
  await scoped(second,true)
  await scoped(await a.open(),false)
  const separate=await inspect(await b.open())
  assert.match(await separate.locator('.pk-focus-summary').innerText(),/未実施/)
  assert.equal(await separate.locator('[data-topic=pressure]').count(),1)
  const saved=await a.load()
  for(const row of rows)assert.equal(saved.find(e=>e.key===row.key).value,row.value)
  for(const [i,step] of [24,3].entries()){
    const key='banbiyori-poker-v1-drill-'+tables[i].result.id+'-1-'+step
    assert.equal(JSON.parse(saved.find(e=>e.key===key).value).last,'solo')
  }
  assert.equal(saved.length,6)
  assert.equal((await b.load()).length,4)
  await duringRound(b)
  await lateConflict(a,true,true)
  await lateConflict(a)
  await lateConflict(a,true)
  assert.equal((await a.load()).length,6)
  assert.deepEqual(errors,[])
  console.log('オンライン2方式・本人2番席・実際の同期API・別タブ競合・同じハンドの別人・弱点の除外と復元 OK')
}finally{await browser.close()}
