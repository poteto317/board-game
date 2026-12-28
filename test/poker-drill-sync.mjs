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
  return {open,load:async()=>(await send({op:'load'})).entries}
}

async function solve(p,index,move){
  await tap(p.locator('.past-game.poker').nth(index),'次の一手')
  const quiz=p.locator('.pk-drill')
  await quiz.locator('.pk-question').waitFor()
  assert.equal(await quiz.locator('.pk-seat').nth(1).getAttribute('data-you'),'true')
  if(move)await quiz.locator('[data-action='+move+']').click()
  const sent=p.waitForResponse(r=>r.url()===url+'api/player'&&r.request().postDataJSON()?.op==='save')
  await tap(quiz,'答える')
  await quiz.locator('.pk-feedback').waitFor()
  return (await sent).status()
}

try{
  const a=await account(),b=await account()
  const first=await a.open(),second=await a.open()
  assert.equal(await solve(first,0,'call'),200)
  assert.equal(await solve(second,0,'fold'),409)
  await second.getByText(/練習結果を保存できません/).waitFor()
  await tap(second.locator('.pk-drill'),'閉じる')
  assert.equal(await solve(second,1),200)
  const saved=await a.load()
  for(const row of rows)assert.equal(saved.find(e=>e.key===row.key).value,row.value)
  for(const [i,step] of [24,3].entries()){
    const key='banbiyori-poker-v1-drill-'+tables[i].result.id+'-1-'+step
    assert.equal(JSON.parse(saved.find(e=>e.key===key).value).last,'solo')
  }
  assert.equal(saved.length,6)
  assert.equal((await b.load()).length,4)
  assert.deepEqual(errors,[])
  console.log('オンライン2方式・本人2番席・実際の同期API・別タブ競合・同じハンドの別人 OK')
}finally{await browser.close()}
