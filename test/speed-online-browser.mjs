// node --experimental-strip-types test/speed-online-browser.mjs [webkit]
import assert from 'node:assert/strict'
import QRCode from 'qrcode'
import {fixture,button,choice,speed,origin,tops,screenshot} from './speed-browser-tools.mjs'

const scene=await fixture()
const menu=p=>button(p,'対戦メニュー')
const ready=p=>button(p,'準備完了')
const end=p=>p.locator('.sp-end')
async function start(a,b){
  await Promise.all([ready(a).click(),ready(b).click()])
  for(const p of [a,b])await p.locator('.sp-field').waitFor()
}
async function samePiles(a,b,old){
  const until=Date.now()+7500
  while(Date.now()<until){
    const [x,y]=await Promise.all([tops(a),tops(b)])
    if(x.length===2&&String(x)===String(y)&&String(x)!==String(old))return
    await a.waitForTimeout(60)
  }
  assert.fail('台札が両画面へ反映されませんでした')
}

async function qr(page){
  const code=await page.locator('.room-code b').innerText()
  assert.match(code,/^\d{6}$/)
  const url=origin+'/?room='+code
  await page.locator('.invitation button.primary').click()
  assert.equal(await page.evaluate(()=>window.shared),url)
  const ref=QRCode.create(url,{errorCorrectionLevel:'M'}).modules
  const cells=await page.locator('.qr').evaluate(async(img,size)=>{
    await img.decode()
    const c=document.createElement('canvas'),width=c.width=c.height=img.naturalWidth
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0)
    const center=i=>Math.floor((i+4.5)*width/(size+8))
    return Array.from({length:size*size},(_,i)=>Number(ctx.getImageData(center(i%size),center(Math.floor(i/size)),1,1).data[0]<128))
  },ref.size)
  assert.deepEqual(cells,[...ref.data])
  return {url,code}
}

async function inbox(a){
  await a.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
    origin:location.origin,data:{type:'banbiyori-open-friends'}
  })))
  const notice=a.getByRole('dialog',{name:'フレンドからのお知らせ'})
  await notice.waitFor()
  return notice
}

async function enter(a,b,useLink,whileWaiting){
  await speed(a).click()
  await choice(a,'部屋をつくる').click()
  const {code,url}=await qr(a)
  await whileWaiting?.()
  if(useLink)await b.goto(url)
  const form=b.locator((useLink?'dialog[open]':'.lobby')+' .join-form')
  if(!useLink)await form.locator('input').fill(code)
  else assert.equal(await form.locator('input').inputValue(),code)
  await form.locator('button').click()
  await a.locator('.sp-online').waitFor()
  await ready(b).waitFor()
}

async function guest(){
  const options={},a=await scene.device(null,390,844,options),b=await scene.device(null,1000,720)
  assert.equal(await a.locator('.game-card').count(),13)
  await a.locator('.tutorial-open').click()
  await a.locator('.tutorial-course.speed').click()
  await a.locator('.sp-lesson').waitFor()
  await a.locator('.sp-lesson .modal-head .icon').last().click()
  await a.locator('dialog[open] .modal-head .icon').last().click()
  await a.locator('.solo-shortcut').click()
  await a.locator('.solo-game.speed').click()
  assert.equal(await a.locator('.levels button').count(),3)
  for(let i=0;i<2;i++)await a.locator('dialog[open] .modal-head .icon').last().click()
  await enter(a,b,true)
  await screenshot(a,'waiting')
  await start(a,b)
  await samePiles(a,b)
  let count=0
  for(let i=0;i<170&&!await end(a).count();i++){
    for(const page of [a,b]){
      const before=count===0?await tops(page):null
      const moved=await page.evaluate(async()=>{
        const hand=document.querySelector('.sp-seat.near')
        if(!hand)return false
        const s=hand.dataset.seat
        const jam=document.querySelector('.sp-field').dataset.stuck==='true'
        for(const card of hand.querySelectorAll('[data-slot][data-card]:not(:disabled)')){
          for(const pile of document.querySelectorAll('[data-pile]')){
            const gap=Math.abs(Math.floor(card.dataset.card/4)-Math.floor(pile.dataset.card/4))
            if(jam?pile.dataset.pile!==s:gap!==1&&gap!==12)continue
            card.click()
            await new Promise(r=>requestAnimationFrame(r))
            pile.querySelector('[data-for="'+s+'"]').click()
            return true
          }
        }
        return false
      })
      if(moved){
        count++
        if(count===1){
          await samePiles(a,b,before)
          await screenshot(b,'online')
        }
      }
    }
    await a.waitForTimeout(160)
  }
  assert.ok(count>0)
  await Promise.all([end(a).waitFor(),end(b).waitFor()])
  const result=async p=>({text:await end(p).locator('h3').innerText(),left:await end(p).locator('.sp-score b').allTextContents()})
  const one=await result(a),two=await result(b)
  assert.deepEqual(one.left,two.left.reverse())
  if(one.text.includes('引き分け'))assert.equal(one.text,two.text)
  else assert.notEqual(one.text,two.text)
  for(const p of [a,b]){
    assert.match(await end(p).innerText(),/記録に残りません/)
    assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>/speed-|banbiyori-seat/.test(k))),[])
  }
  await end(a).getByText('再戦する',{exact:true}).click()
  await end(a).getByText('再戦待ち',{exact:true}).waitFor()
  await button(a,'ホームに戻る').click()
  await a.locator('.resumes button').filter({hasText:'スピード'}).click()
  await a.getByText('再戦の返事を待っています',{exact:true}).waitFor()
  assert.equal(await menu(a).count(),0)
  await end(b).getByText('再戦する',{exact:true}).click()
  await start(a,b)
  let release,paused
  const hold=new Promise(r=>{release=r}),arrived=new Promise(r=>{paused=r})
  options.after=async data=>{if(data.op==='read'){paused();await hold}}
  await Promise.race([arrived,a.waitForTimeout(4500).then(()=>{throw Error('poll did not arrive')})])
  await a.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  options.after=null
  release()
  await speed(a).waitFor()
  assert.equal(await a.locator('.resumes').getByText(/スピード/).count(),0)
  assert.ok(!a.url().includes('room='))
  await a.close()
  await b.close()
  console.log('Lobby, QR, URL, dual play, final hands, rematch, guest restore OK')
}

async function members(){
  const [aa,bb]=await scene.friends()
  // Keep automatic retries offline until the actual click. Re-enabling
  // the service before Playwright finishes the click races the retry timer.
  let code
  const options={
    rejectSave:p=>p.evaluate(()=>!window.speedRetry),
    // Resuming an invitation claims the seat before the first timed read.
    // The player may leave again before that poll ever runs.
    after(data){if(data.op==='speed'&&data.move?.type==='take')code=data.code}
  }
  const old=await scene.device(aa),b=await scene.device(bb)
  let a=old
  await speed(a).click()
  await choice(a,'フレンドを招待').click()
  await a.locator('.choose-game').click()
  assert.equal(await a.locator('.friend-game.speed').getAttribute('aria-pressed'),'true')
  await a.locator('.send-invite').click()
  await a.locator('.friend-wait').waitFor()
  await b.locator('.friends-open').click()
  await b.locator('.accept-invite').click()
  await start(a,b)
  await menu(a).click()
  await button(a,'ホームに戻る').click()
  async function resume(p){
    await p.locator('.lobby button').filter({hasText:/対戦に戻る/}).first().click()
    await p.locator('.sp-field').waitFor()
    await p.locator('.sp-format .live').waitFor()
  }
  await a.reload()
  await resume(a)
  a=await scene.device(aa,390,844,options)
  await resume(a)
  await old.getByText('この画面では操作できません').waitFor()
  assert.equal(await old.locator('.sp-field').count(),0)
  assert.equal(await menu(old).count(),0)
  await old.close()
  // A returning member can first learn of the finish when reopening
  // the room. Both the arena and result dialog mount on that first render.
  await menu(a).click()
  await button(a,'ホームに戻る').click()
  await menu(b).click()
  await button(b,'投了する').click()
  await end(b).waitFor()
  await a.locator('.lobby button').filter({hasText:/対戦に戻る/}).first().click()
  await end(a).waitFor()
  await button(a,'再保存').waitFor()
  assert.ok(await button(a,'再保存').evaluate(el=>{
    const r=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),'recovered result is on top')
  assert.ok(await button(a,'再戦する').isDisabled())
  const pending=await inbox(a)
  assert.match(await pending.innerText(),/保存が終わっていません/)
  assert.equal(await pending.getByText('一覧を開く').count(),0)
  await pending.getByText('結果に戻る').click()
  await button(a,'再保存').waitFor()
  // Expire the real in-memory room after both players have received the
  // finish. A room read must never take away the independent save controls.
  assert.match(code,/^\d{6}$/)
  await scene.db.prepare('UPDATE rooms SET expires=0 WHERE code=?').bind(code).run()
  for(const p of [a,b]){
    await p.locator('.sp-format').filter({hasText:'接続終了'}).waitFor()
    assert.equal(await end(p).count(),1,'confirmed result survives room expiry')
    await end(p).getByText(/有効期限/).waitFor()
    assert.ok(await button(p,'再戦する').isDisabled())
    assert.equal(await p.locator('.sp-online [aria-label="対戦メニュー"]').count(),0)
  }
  // Hold an automatic save between pressing Home and releasing it.
  // Its center must remain under the pointer even when Retry disappears.
  await button(a,'再保存').waitFor()
  const reject=options.rejectSave
  let release
  const hold=new Promise(resolve=>{release=resolve})
  options.rejectSave=async()=>{await hold;return true}
  try{
    const home=button(a,'ホームに戻る')
    const box=await home.boundingBox()
    await screenshot(a,'save-failed')
    await a.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await a.mouse.down()
    await end(a).getByText('成績を保存中…',{exact:true}).waitFor({timeout:32000})
    const now=await home.boundingBox()
    await a.mouse.up()
    assert.ok(Math.abs(now.y-box.y)<2,'Home stays under the pointer during automatic retry')
    await button(a,'結果に戻る').click()
  }finally{
    options.rejectSave=reject
    release()
  }
  await a.evaluate(()=>document.addEventListener('click',e=>{
    if(e.target.closest('button')?.textContent==='再保存')window.speedRetry=true
  },true))
  await button(a,'再保存').click()
  await end(a).getByText(/対戦成績に保存/).waitFor()
  const complete=await inbox(a)
  assert.doesNotMatch(await complete.innerText(),/保存が終わっていません|引き続き札/)
  await complete.getByText('あとで').click()
  for(const [page,who] of [[a,'勝ち'],[b,'負け']]){
    await button(page,'ホームに戻る').click()
    await page.locator('.results-open').click()
    await page.locator('.result-game.speed').click()
    await page.locator('.result-book [data-mode=online]').click()
    const row=page.locator('.past-game.speed')
    await row.waitFor()
    assert.equal(await row.count(),1)
    assert.match(await row.innerText(),new RegExp(who))
    await screenshot(page,'member-'+(page===a?'win':'loss'))
  }
  await a.close()
  await b.close()
  console.log('Friend invitation, member recovery, resignation, room expiry, retry and per-player records OK')
  await waitingTab(aa)
  await seatSync(aa,bb)
}

// A waiting tab can be suspended long enough for a different device to
// open the same seat and start the game. A background read is not consent
// to take it back.
async function waitingTab(actor){
  let claims=0
  const old=await scene.device(actor,390,844,{after(data){if(data.move?.type==='take')claims++}})
  await speed(old).click()
  await choice(old,'部屋をつくる').click()
  const code=await old.locator('.room-code b').innerText()
  await old.evaluate(()=>{
    Object.defineProperty(document,'hidden',{configurable:true,value:true})
    document.dispatchEvent(new Event('visibilitychange'))
  })
  async function join(player){
    const p=await scene.device(player)
    const form=p.locator('.lobby .join-form')
    await form.locator('input').fill(code)
    await form.locator('button').click()
    return p
  }
  const b=await join(null)
  await ready(b).waitFor()
  const current=await join(actor)
  await start(current,b)
  await old.evaluate(()=>{
    delete document.hidden
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await old.locator('.lobby, .sp-field').first().waitFor()
  assert.equal(claims,0,'a resumed waiting tab must not take control')
  await old.getByText('別の画面で操作を開始しました。').waitFor()
  await menu(current).click()
  await button(current,'投了する').click()
  await Promise.all([end(current).waitFor(),end(b).waitFor()])
  await Promise.all([old,current,b].map(p=>p.close()))
  console.log('A stale waiting tab cannot take the active screen seat')
}

async function seatSync(aa,bb){
  const a=await scene.device(aa),b=await scene.device(bb)
  const notice=p=>p.locator('.seat-notice')
  let conflicts=0
  for(const p of [a,b]){
    // Fail only the seat, leaving room reads and finished scores online.
    await p.route('**/api/player',async route=>{
      const data=route.request().postDataJSON()
      if(data?.op!=='save'||data.entries.length!==1||data.entries[0].key!=='banbiyori-seat-v1'||!data.entries[0].value)
        return route.fallback()
      if(p===b){
        conflicts++
        return route.fulfill({status:409,json:{saved:[false]}})
      }
      if(await p.evaluate(()=>!!window.seatRetry))return route.fallback()
      return route.fulfill({status:503,json:{error:'unavailable'}})
    })
  }
  await a.evaluate(()=>document.addEventListener('click',e=>{
    if(e.target.closest('.seat-notice button'))window.seatRetry=true
  },true))
  async function retry(){
    await notice(a).getByText('再試行').click()
    await notice(a).waitFor({state:'detached'})
    await a.waitForFunction(()=>window.seatRetry)
  }
  await enter(a,b,false)
  await notice(b).getByText(/この部屋に戻れない/).waitFor()
  assert.equal(await notice(b).locator('button').count(),0)
  await screenshot(a,'seat-retry')
  await screenshot(b,'seat-conflict')
  await retry()
  await menu(b).click()
  await b.locator('.sp-break .seat-notice').waitFor()
  assert.doesNotMatch(await b.locator('.sp-break').innerText(),/ホームから試合に戻れます/)
  await button(b,'試合に戻る').click()
  await start(a,b)
  await menu(a).click()
  await button(a,'投了する').click()
  for(const page of [a,b])await end(page).getByText(/対戦成績に保存/).waitFor()
  assert.equal(conflicts,1)
  await a.evaluate(()=>{window.seatRetry=false})
  await button(a,'再戦する').click()
  await button(a,'再戦待ち').waitFor()
  await end(a).locator('.seat-notice').waitFor()
  await retry()
  await end(a).getByText(/対戦成績に保存/).waitFor()
  await Promise.all([a.close(),b.close()])
  console.log('Seat retries, conflict warning, independent scores and rematch waiting OK')
}

async function waitingDialogs(){
  for(const name of ['設定','ヘルプ']){
    const a=await scene.device(),b=await scene.device()
    const close=a.locator('dialog[open]:not(.sp-game) [aria-label="閉じる"]')
    let notice
    await enter(a,b,false,async()=>{
      await button(a,name).click()
      await close.waitFor()
      if(name==='ヘルプ')notice=await inbox(a)
    })
    await ready(b).click()
    await a.locator('.sp-format .live').waitFor()
    async function dismiss(el){
      assert.ok(await el.evaluate(button=>{
        const rect=button.getBoundingClientRect()
        return button.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))
      }),name+' can be closed above the table')
      await el.click()
    }
    if(notice)await dismiss(notice.getByText('あとで',{exact:true}))
    await dismiss(close)
    await ready(a).click()
    await Promise.all([a,b].map(p=>p.locator('.sp-field').waitFor()))
    await samePiles(a,b)
    await Promise.all([a.close(),b.close()])
  }
  console.log('Settings, help and notification stay operable through pairing OK')
}

async function byNumber(){
  let writes=0
  const a=await scene.device(null,390,844,{after(data,res){
    // The server accepted the move, but the client never got its reply.
    if(data.move?.type==='ready'&&res.ok&&++writes===1)return 'drop'
  }}),b=await scene.device()
  await enter(a,b,false)
  await ready(a).click()
  await button(a,'相手の準備待ち').waitFor()
  await ready(b).click()
  for(const p of [a,b])await p.locator('.sp-field').waitFor()
  await samePiles(a,b)
  assert.equal(writes,1)
  await a.close()
  await b.close()
  console.log('6-digit code, lost reply without duplicate submission OK')
}
try{
  if(!process.argv.includes('member')&&!process.argv.includes('dialogs'))await guest()
  if(!process.argv.includes('guest'))await waitingDialogs()
  if(!process.argv.includes('guest')&&!process.argv.includes('dialogs')){
    await members()
    await byNumber()
  }
}finally{await scene.close()}
