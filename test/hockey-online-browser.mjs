import assert from 'node:assert/strict'
import {browser,device,button,tap,errors,has,url,bounds,remote} from './mahjong-browser-tools.mjs'
import {online,state,press,handshake,quit,finishMatch,lostRematch} from './hockey-network.mjs'

const pages=[]
const photo=async(p,name)=>{
  await bounds(p,'online-'+name)
  if(has('images'))await p.screenshot({path:'work/netrink-'+name+'.png'})
}
async function host(p){
  await tap(p,'エアホッケー')
  const list=p.locator('.modes.hockey')
  await list.waitFor()
  await photo(p,'menu')
  if(has('fit')&&p.viewportSize().width===320){
    const allVisible=await list.evaluate(el=>{
      const dialog=el.closest('dialog').getBoundingClientRect()
      return [...el.querySelectorAll('button')].every(btn=>btn.getBoundingClientRect().bottom<=dialog.bottom+1)
    })
    assert.ok(allVisible,'all five choices and tutorial fit on 320 × 584')
  }
  for(const label of ['CPUと対戦','1台で遊ぶ','部屋をつくる','フレンドを招待','部屋に参加'])
    assert.equal(await list.getByText(label,{exact:true}).count(),1,label)
  await list.getByText('部屋をつくる',{exact:true}).click()
  const code=await p.locator('.room-code b').innerText()
  assert.match(code,/^\d{6}$/)
  const qr=p.locator('.qr')
  await qr.waitFor()
  assert.match(await qr.getAttribute('alt'),new RegExp(code))
  assert.match(await qr.getAttribute('src'),/^data:image\/png/)
  await photo(p,'waiting')
  return code
}
async function join(p,code,link){
  if(link)await p.goto(new URL('?room='+code,url).href)
  else{
    await tap(p,'エアホッケー')
    await p.locator('.modes.hockey').getByText('部屋に参加',{exact:true}).click()
    await p.locator('dialog[open] .join-form input').fill(code)
  }
  const form=p.locator('dialog[open] .join-form')
  assert.equal(await form.locator('input').inputValue(),code)
  await button(form,'参加する').click()
  await state(p,'standby')
}
const api='**/api/room'
const nextMove=p=>p.waitForRequest(req=>req.url().endsWith('/api/room')&&req.postDataJSON().op==='rink')

async function withdraw(p){
  await press(p,'準備完了')
  await online(p).getByText('相手の準備を待っています',{exact:true}).waitFor()
  await p.keyboard.press('Escape')
  await online(p).getByText('試合を終了しますか？',{exact:true}).waitFor()
  const poll=await p.waitForResponse(r=>r.url().endsWith('/api/room')&&r.request().postDataJSON().move?.type==='watch')
  const snapshot=await poll.json()
  assert.ok(!snapshot.ready.includes(snapshot.seat),'Back must withdraw readiness before asking for confirmation')
  await press(p,'戻る')
  console.log('Withdraw readiness on Back PASS')
}

// Lose the ready response and keep the player disconnected beyond the
// permission window. Recovery should query the table, then wait for a tap.
async function expireReady(p){
  let lostAt=0
  await p.route(api,async route=>{
    const q=route.request().postDataJSON()
    if(!lostAt&&q.move?.type==='ready'){
      await route.fetch()
      lostAt=Date.now()
      return route.abort()
    }
    if(lostAt&&Date.now()-lostAt<5200)return route.abort()
    return route.continue()
  })
  await press(p,'準備完了')
  await online(p).getByText('再接続中…',{exact:true}).waitFor()
  const move=nextMove(p)
  assert.equal((await move).postDataJSON().move.type,'watch','Expired consent was replayed')
  await p.unroute(api)
  await p.waitForFunction(()=>!document.querySelector('.hk-actions .primary')?.disabled)
  console.log('Expired ready vote after lost acknowledgement PASS')
}


// Stop just the paint clock in one tab. Requests and the peer keep running.
async function holdFrames(p,ms){
  await p.evaluate(delay=>{
    const schedule=window.requestAnimationFrame
    const until=performance.now()+delay
    window.requestAnimationFrame=fn=>schedule.call(window,now=>{
      const remaining=until-now
      if(remaining<=0)fn(now)
      else setTimeout(()=>fn(performance.now()),remaining)
    })
    setTimeout(()=>{window.requestAnimationFrame=schedule},delay)
  },ms)
}
async function frameStalls(a,b){
  await holdFrames(a,920)
  await a.waitForTimeout(2000)
  const reply=await a.waitForResponse(r=>r.ok()&&r.url().endsWith('/api/room')&&r.request().postDataJSON().move?.type==='play')
  const {elapsed,ack}=await reply.json()
  assert.ok(elapsed-ack<10,'The recovered renderer is still behind by '+(elapsed-ack)+' frames')
  console.log('Short frame stall caught up',elapsed-ack,'frames behind')
  await holdFrames(a,2200)
  await Promise.all([a,b].map(p=>state(p,'paused',6500)))
  await a.waitForTimeout(800)
  await handshake(a,b,true)
  console.log('Long frame stall paused both sides PASS')
}

async function expiredRoom(a,b){
  const number=await host(a)
  await join(b,number,false)
  await state(a,'standby')
  let attempts=0
  await b.route(api,route=>{
    attempts++
    return route.fulfill({status:404,json:{error:'missing',message:'部屋の有効期限が切れました。'}})
  })
  await online(b).getByRole('alert').waitFor()
  assert.match(await online(b).innerText(),/部屋の有効期限/)
  assert.doesNotMatch(await online(b).innerText(),/再接続中|通信を待たず/)
  await b.waitForTimeout(1400)
  assert.equal(attempts,1)
  await press(b,'ホームに戻る')
  await b.unroute(api)
  await b.locator('.game-card.hockey').waitFor()
  assert.equal(await b.locator('.resumes button').count(),0)
  await press(a,'試合を終了')
  await press(a,'終了してホームへ')
  await a.locator('.game-card.hockey').waitFor()
  console.log('Expired room explains failure, stops retry and returns home PASS')
}

async function lostExit(a,b){
  const trace=[]
  await a.route(api,async route=>{
    const q=route.request().postDataJSON()
    if(q.move?.type==='quit'&&!trace.length){
      const reply=await route.fetch()
      trace.push([q.move.type,(await reply.json()).status])
      return route.abort()
    }
    if(trace.length)trace.push([q.op])
    return route.continue()
  })
  await quit(a,b)
  await a.unroute(api)
  assert.deepEqual(trace,[['quit','closed'],['read']])
  console.log('Lost quit acknowledgement, recovered closure and returned home PASS')
}

const progress=new Map()
function observe(p){
  const data={plays:0,moved:false,goals:0}
  progress.set(p,data)
  p.on('response',async res=>{
    if(!res.url().endsWith('/api/room')||!res.ok())return
    const body=res.request().postDataJSON()
    if(body.move?.type!=='play')return
    data.plays++
    const s=await res.json().catch(()=>null)
    if(!s?.rink)return
    if(Math.abs(s.rink.field.pads[s.seat].x-260)>55)data.moved=true
    data.goals=Math.max(data.goals,...s.rink.score)
  })
}

try{
  const a=await device(390,844),b=await device(844,390)
  pages.push(a,b)
  for(const p of pages){p.setDefaultTimeout(30000);observe(p)}
  if(has('failure')&&!remote)await expiredRoom(a,b)
  const code=await host(a)
  await join(b,code,false)
  await state(a,'standby')
  await photo(a,'ready')
  await photo(b,'ready-wide')
  if(has('withdraw')&&!remote)await withdraw(a)
  if(has('expire')&&!remote)await expireReady(a)
  let dropped=false
  if(has('loss')&&!remote){
    await b.route('**/api/room',async route=>{
      if(!dropped&&route.request().postDataJSON().move?.type==='play'){
        dropped=true
        await route.fetch()
        return route.abort()
      }
      await route.continue()
    })
  }
  await handshake(a,b)
  await a.locator('.hk-online[data-phase=play]').waitFor()
  if(has('loss')&&!remote)assert.equal(dropped,true)
  if(has('stalls')&&!remote)await frameStalls(a,b)
  await photo(a,'play')
  await photo(b,'play-wide')
  for(const p of pages){
    await online(p).locator('canvas').focus()
    await p.keyboard.down('ArrowLeft')
    await p.keyboard.down('ArrowUp')
    await p.waitForTimeout(420)
    await p.keyboard.up('ArrowLeft')
    await p.keyboard.up('ArrowUp')
  }
  await a.waitForTimeout(1200)
  await a.setViewportSize({width:844,height:390})
  await Promise.all(pages.map(p=>state(p,'paused')))
  await photo(a,'rotated')
  console.log('Online play and rotation',Array.from(progress.values()))
  for(const p of pages)assert.ok(progress.get(p).moved,'own input reached server')
  await handshake(b,a,true)
  if(has('disconnect')&&!remote){
    await b.context().setOffline(true)
    await state(a,'paused')
    assert.match(await online(a).innerText(),/通信が途切れ/)
    await b.context().setOffline(false)
    await state(b,'paused')
    await handshake(a,b,true)
    console.log('Network timeout and joint resume PASS')
  }
  await press(a,'一時停止')
  await state(b,'paused')
  if(has('exit')&&!remote)await lostExit(a,b)
  else await quit(a,b)
  console.log('Number, rotation, mutual resume, pause and quit PASS')
  await a.setViewportSize({width:320,height:584})
  const next=await host(a)
  await join(b,next,true)
  await state(a,'standby')
  await photo(a,'ready-small')
  await handshake(a,b)
  if(!has('short')){
    await finishMatch(a,b)
    await photo(a,'finish')
    if(has('first')&&!remote)await lostRematch(b,true)
    else{
      await press(b,'もう一度対戦')
      await online(b).getByText('相手の返事を待っています',{exact:true}).waitFor()
    }
    if(has('vote')&&!remote)await lostRematch(a)
    else await press(a,'もう一度対戦')
    await Promise.all(pages.map(p=>state(p,'standby')))
    for(const p of pages)assert.deepEqual(await online(p).locator('.hk-hud .hk-score b').allTextContents(),['0','0'])
  }else{
    await press(b,'一時停止')
    await state(a,'paused')
  }
  await quit(b,a)
  for(const p of pages)assert.deepEqual(await p.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)]
    .filter(k=>/banbiyori-(hockey|seat|result)/.test(k))),[])
  const last=await host(a)
  await tap(a,'部屋を閉じる')
  await a.locator('.game-card.hockey').waitFor()
  assert.ok(!a.url().includes(last))
  assert.deepEqual(errors,[])
  console.log('Link join, cancellation and no guest records PASS')
}catch(error){
  for(const p of pages){
    const label=pages.indexOf(p)
    console.log('Player',label,(await p.locator('body').innerText().catch(()=>'-')).replaceAll(/\d{6}/g,'------').slice(-260))
    await p.screenshot({path:'work/netrink-failed-'+label+'.png'}).catch(()=>{})
  }
  console.log('Page errors',errors.slice(-2))
  throw error
}finally{await browser.close()}
