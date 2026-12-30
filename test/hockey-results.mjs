import assert from 'node:assert/strict'
import {parseFilm} from '../lib/hockey/archive.ts'
import {browser,device,memberDevice,errors,tap} from './mahjong-browser-tools.mjs'
import {initial,selectMode,choose,ui,begin,finish,freeze,tick,training,scores,capture} from './hockey-play.mjs'

const records=p=>p.evaluate(()=>Object.entries(testBook).filter(([k])=>k.startsWith('banbiyori-hockey-v1-')).map(([,v])=>JSON.parse(v)))
async function accountHelp(p){
  await p.locator('.player-button').first().click()
  const description=await ui(p).innerText()
  const count=await p.locator('.covers .game-card:not(.jigsaw)').count()
  assert.ok(description.includes(count+'種類の対戦ゲームの成績'))
  assert.match(description,/鬼ごっこ/)
  assert.match(description,/エアホッケーは最後まで遊んだCPU戦とオンライン対戦/)
  assert.match(description,/リプレイ/)
  await choose(p,'閉じる')
}
const films=p=>p.evaluate(()=>Object.entries(testBook).filter(([k])=>k.startsWith('banbiyori-hk-film-v1-')).map(([,v])=>v))
const notice=p=>p.locator('.hk-save')
const count=async(p,n)=>assert.equal((await records(p)).length,n)
async function enter(p){
  await selectMode(p,'CPUと対戦')
  await choose(p,'強い')
  await begin(p)
}
async function play(p){
  await finish(p)
  await tick(p,240)
  assert.deepEqual(await scores(p),['0','5'])
}
async function guest(){
  const p=await device(...initial)
  await accountHelp(p)
  await freeze(p)
  await p.evaluate(()=>{Math.random=()=>0})
  await enter(p)
  await play(p)
  assert.equal(await notice(p).count(),0)
  await choose(p,'ホームに戻る')
  await p.locator('.results-open').first().click()
  await p.locator('.guest-results').waitFor()
  assert.deepEqual(await p.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(k=>/hockey|hk-film|result-v/.test(k))),[])
  await p.close()
}
async function results(p,n){
  await p.locator('.results-open').first().click()
  await p.locator('.result-book').waitFor()
  // The shared totals wait for asynchronous mahjong records as well.
  await tick(p,140)
  const games=p.locator('.result-game')
  assert.equal(await games.count(),13)
  assert.equal(await p.locator('.result-game.memory').count(),1)
  assert.equal(await p.locator('.result-game.speed').count(),1)
  assert.equal(await p.locator('.result-game.tag').count(),1)
  assert.equal(await games.evaluateAll(b=>new Set(b.map(x=>x.offsetTop)).size),2)
  assert.equal(await p.locator('.result-scope span').innerText(),n+'局')
  assert.equal(await p.locator('.past-game.hockey').count(),n)
  await p.locator('.result-game.hockey').click()
  assert.equal(await p.locator('.result-modes button').count(),2)
  await p.locator('.result-modes [data-mode=online]').click()
  assert.equal(await p.locator('.past-game.hockey').count(),0)
  assert.equal(await p.locator('.result-table').count(),0)
  await p.locator('.result-modes [data-mode=cpu]').click()
  assert.equal(await p.locator('.weakness-link').count(),0)
  assert.equal(await p.locator('.result-scope span').innerText(),n+'試合')
  assert.equal(await p.locator('[data-level=hard] td.loss').innerText(),String(n))
  assert.equal(await p.locator('[data-level=normal] td.loss').innerText(),'0')
  assert.equal(await p.locator('.past-game.hockey').count(),n)
  assert.match(await p.locator('.past-game.hockey').first().innerText(),/負け[\s\S]*強い[\s\S]*0\s*対\s*5/)
  await capture(p,'results-'+n)
  await p.locator('.past-game.hockey').first().scrollIntoViewIfNeeded()
  await capture(p,'past-'+n)
  if(n===1){
    await p.locator('.past-game.hockey').first().getByRole('button',{name:'動きの分析'}).click()
    const replay=p.locator('dialog.hk-replay[open]')
    const bar=replay.getByRole('slider',{name:'再生位置'})
    await bar.waitFor()
    assert.ok(Number(await bar.inputValue())>0)
    await tick(p,120)
    await capture(p,'analysis')
    await bar.press('End')
    assert.deepEqual(await replay.locator('.hk-tally b').allTextContents(),['0','5'])
    await replay.getByRole('button',{name:'閉じる'}).click()
    await count(p,1)
  }
  const filter=ui(p).getByRole('combobox',{name:'履歴の強さ'})
  await filter.selectOption('easy')
  assert.equal(await p.locator('.past-game.hockey').count(),0)
  await filter.selectOption('hard')
  assert.equal(await p.locator('.past-game.hockey').count(),n)
  await p.locator('.result-game.chess').click()
  assert.equal(await p.locator('.past-game.hockey').count(),0)
  await ui(p).locator('[data-mode=online]').click()
  await p.locator('.result-game.all').click()
  assert.equal(await p.locator('.past-game.hockey').count(),0)
  await p.locator('.result-game.hockey').click()
  assert.equal(await ui(p).locator('[data-mode=online]').getAttribute('aria-pressed'),'true')
  await p.locator('.result-game.all').click()
  await ui(p).locator('[data-mode=shared]').click()
  await p.locator('.result-game.hockey').click()
  assert.equal(await ui(p).locator('[data-mode=cpu]').getAttribute('aria-pressed'),'true')
  await choose(p,'閉じる')
}
async function member(){
  const p=await memberDevice(...initial)
  await accountHelp(p)
  await freeze(p)
  await p.evaluate(()=>{Math.random=()=>0})
  await enter(p)
  await play(p)
  await count(p,1)
  assert.match(await notice(p).innerText(),/保存しました/)
  await capture(p,'saved')
  const [r]=await records(p)
  const film=parseFilm((await films(p))[0],r)
  assert.ok(film,'CPU match was not recorded')
  assert.equal(film.goals.length,5)
  assert.match(await notice(p).innerText(),/リプレイ/)
  assert.deepEqual([r.level,r.blue,r.red],['hard',0,5])
  await choose(p,'ホームに戻る')
  await results(p,1)
  await enter(p)
  await tick(p,3000)
  await choose(p,'一時停止')
  await choose(p,'終了してホームへ')
  await count(p,1)
  await tap(p,'エアホッケー')
  await choose(p,'チュートリアル')
  await training(p)
  await choose(p,'対戦方法を選ぶ')
  await ui(p).getByText('1台で遊ぶ',{exact:true}).click()
  await begin(p)
  await finish(p)
  assert.deepEqual(await scores(p),['5','0'])
  assert.equal(await notice(p).count(),0)
  await choose(p,'対戦方法を変える')
  await count(p,1)
  assert.equal((await films(p)).length,1)
  await ui(p).getByText('CPUと対戦',{exact:true}).click()
  await choose(p,'強い')
  await begin(p)
  await p.evaluate(()=>{window.failTestSave=true})
  await play(p)
  await count(p,1)
  assert.match(await notice(p).innerText(),/保存待ち/)
  await capture(p,'retry')
  await p.evaluate(()=>{window.failTestSave=false})
  await tick(p,6000)
  await count(p,2)
  assert.match(await notice(p).innerText(),/保存しました/)
  await choose(p,'もう一度対戦')
  await play(p)
  await count(p,3)
  assert.equal(new Set((await records(p)).map(r=>r.id)).size,3)
  await choose(p,'ホームに戻る')
  await results(p,3)
  assert.equal((await films(p)).length,3)
  // A rejected row is different from a transient transport failure.
  await p.evaluate(()=>{
    const send=window.fetch.bind(window)
    window.fetch=(input,init)=>{
      if(init?.body&&new URL(input,location.href).pathname==='/api/player'){
        const cmd=JSON.parse(init.body)
        if(cmd.op==='save')return Promise.resolve(new Response(JSON.stringify({saved:cmd.entries.map(()=>false)})))
      }
      return send(input,init)
    }
  })
  await enter(p)
  await play(p)
  await count(p,3)
  assert.match(await notice(p).innerText(),/保存できませんでした/)
  await p.close()
}

async function otherLevels(){
  const p=await memberDevice(...initial)
  await freeze(p)
  await p.evaluate(()=>{Math.random=()=>0})
  for(const [i,label] of ['やさしい','ふつう'].entries()){
    await selectMode(p,'CPUと対戦')
    await choose(p,label)
    await begin(p)
    if(!i)await p.evaluate(()=>{
      const send=window.fetch.bind(window)
      window.holdFilm=true
      window.fetch=(url,init)=>{
        if(window.holdFilm&&init?.body&&new URL(url,location.href).pathname==='/api/player'){
          const cmd=JSON.parse(init.body)
          if(cmd.op==='save'&&cmd.entries.some(e=>e.key.startsWith('banbiyori-hk-film-'))){
            return Promise.resolve(new Response(null,{status:503}))
          }
        }
        return send(url,init)
      }
    })
    if(i===1)await p.evaluate(()=>{
      const send=window.fetch.bind(window)
      window.fetch=(url,init)=>{
        if(init?.body&&new URL(url,location.href).pathname==='/api/player'){
          const cmd=JSON.parse(init.body)
          if(cmd.op==='save'){
            const saved=cmd.entries.map(({key,value})=>{
              if(key.startsWith('banbiyori-hk-film-'))return false
              testBook.setItem(key,value)
              return true
            })
            return Promise.resolve(new Response(JSON.stringify({saved}),{status:409}))
          }
        }
        return send(url,init)
      }
    })
    await finish(p)
    await tick(p,300)
    await count(p,i+1)
    const score=(await records(p))[i]
    assert.equal(score.level,i?'normal':'easy')
    if(!i){
      assert.equal((await films(p)).length,0)
      assert.match(await notice(p).innerText(),/成績を保存しました。リプレイは保存待ち/)
      await p.evaluate(()=>{window.holdFilm=false})
      await tick(p,9000)
      assert.ok(parseFilm((await films(p))[0],score))
      assert.match(await notice(p).innerText(),/成績とリプレイを保存しました/)
    }
    else assert.match(await notice(p).innerText(),/成績を保存しました[\s\S]*リプレイ.*保存できません/)
    await choose(p,'ホームに戻る')
  }
  assert.equal((await films(p)).length,1)
  await p.close()
}
try{
  await member()
  await guest()
  await otherLevels()
  assert.deepEqual(errors,[])
  console.log('OK hockey results, modes, totals, levels, retry and privacy',initial)
}finally{await browser.close()}
