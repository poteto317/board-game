import assert from 'node:assert/strict'
import {browser,device,errors,tap,has,bounds,remote,url} from './mahjong-browser-tools.mjs'

const count=has('four')?4:has('three')?3:2
const companion=has('mixed')?await (await import('playwright-core')).webkit.launch():null
const users=[]
const arena=p=>p.locator('.tag-arena')
const room=p=>p.locator('.tg-wait')
async function shot(p,name){
  await bounds(p,'online '+name)
  if(has('images'))await p.screenshot({path:'work/tag-net-'+count+'-'+name+'.png',animations:'disabled'})
}
async function join(p,code,link=false){
  if(link)await p.goto(url+'?room='+code,{waitUntil:'domcontentloaded'})
  const form=p.locator((link?'dialog[open] ':'.lobby ')+'.join-form')
  if(!link)await form.locator('input').fill(code)
  else assert.equal(await form.locator('input').inputValue(),code)
  await form.locator('button').click()
  await room(p).waitFor()
}
async function enter(p){
  await p.locator('.game-card.tag').click()
  await p.locator('.tg-new').click()
  await room(p).waitFor()
  return (await p.locator('.tg-wait .room-code').innerText()).replace(/\D/g,'')
}

async function trial(){
  const sizes=[[390,844],[320,568],[1366,820],[760,368]]
  for(let i=0;i<count;i++)users.push(await device(...sizes[i],false,companion&&i%2?companion:browser))
  const [a,b]=users
  const drop=new Set(!remote?['create','start']:[])
  if(!remote)await a.route('**/api/room',async route=>{
    const req=route.request().postDataJSON(),type=req.move?.type??req.op
    if(!drop.delete(type))return route.fallback()
    // Commit once, then drop only the response.
    const res=await route.fetch()
    assert.equal(res.status(),200)
    return route.abort()
  })
  const code=await enter(a)
  assert.match(code,/^\d{6}$/)
  await tap(room(a),'30秒')
  await room(a).locator('button[aria-pressed=true]').filter({hasText:'30秒'}).waitFor()
  const course=count>2?'ruins':'woods'
  await room(a).locator('[data-course='+course+']').click()
  await room(a).locator('[data-course='+course+'][aria-pressed=true]').waitFor()
  await room(a).locator('.tg-share').click()
  await a.locator('.tg-links canvas,.tg-links svg.qr,.tg-links .qr').first().waitFor()
  await shot(a,'share')
  await a.locator('.tg-links .modal-head button').last().click()
  await Promise.all(users.slice(1).map((p,i)=>join(p,code,i===0)))
  await room(a).locator('.tg-seat').nth(count-1).waitFor()
  await shot(a,'host')
  await shot(b,'join')
  await b.locator('.tg-actor[data-actor=wolf]').click()
  await b.locator('[data-actor=wolf][aria-pressed=true]').waitFor()
  assert.ok(await room(a).locator('.tg-start').isDisabled())
  await Promise.all(users.slice(1).map(p=>tap(room(p),'準備完了')))
  await room(a).locator('.tg-start:enabled').waitFor()
  await room(a).locator('.tg-start').click()
  await Promise.all(users.map(p=>arena(p).waitFor()))
  assert.equal(drop.size,0)
  const seats=await Promise.all(users.map(p=>arena(p).getAttribute('data-seat')))
  assert.equal(new Set(seats).size,count)
  assert.equal(new Set(await Promise.all(users.map(p=>arena(p).getAttribute('data-it')))).size,1)
  await a.waitForFunction(()=>+document.querySelector('.tag-arena').dataset.tick>0)
  if(count>2){
    // A straight run down the west side of the ruins always crosses a web.
    const caught=users.map(p=>p.waitForFunction(()=>document.querySelector('.tg-player')?.dataset.stuck==='true'))
    await a.keyboard.down('ArrowDown')
    await Promise.all(caught)
    await a.keyboard.up('ArrowDown')
    await shot(a,'web')
    await Promise.all(users.map(p=>p.waitForFunction(()=>document.querySelector('.tg-player')?.dataset.stuck==='false')))
    console.log('PASS all players saw the same web and release')
  }else{
    const before=Number(await arena(a).getAttribute('data-x'))
    await a.keyboard.down('ArrowRight')
    await a.keyboard.down('Shift')
    await a.waitForFunction(x=>+document.querySelector('.tag-arena').dataset.x>x+50,before)
    // From opposite starting corners, meet at the top right. This route
    // is free of traps and walls for every character and either initial tagger.
    const first=await arena(a).getAttribute('data-it')
    await b.keyboard.down('ArrowUp')
    await Promise.all([
      a.waitForFunction(()=>+document.querySelector('.tag-arena').dataset.x>830),
      b.waitForFunction(()=>+document.querySelector('.tag-arena').dataset.y<75)
    ])
    await b.keyboard.up('ArrowUp')
    await b.keyboard.down('ArrowRight')
    await a.keyboard.down('ArrowUp')
    await Promise.all(users.map(p=>p.waitForFunction(it=>document.querySelector('.tag-arena').dataset.it!==it,first)))
    await a.keyboard.up('ArrowUp')
    await b.keyboard.up('ArrowRight')
    console.log('PASS both players saw the same transfer')
    await a.keyboard.up('Shift')
    await a.keyboard.up('ArrowRight')
  }
  await shot(a,'running')
  await tap(arena(b),'退出メニュー')
  await tap(b.locator('.tg-pause'),'ホームに戻る')
  await b.locator('.resumes .link').filter({hasText:'鬼ごっこ'}).click()
  await arena(b).waitFor()
  assert.equal(await arena(b).getAttribute('data-seat'),seats[1])
  if(!remote){
    await b.context().setOffline(true)
    await b.locator('.tg-connection').waitFor()
    await b.context().setOffline(false)
    await b.locator('.tg-connection').waitFor({state:'detached'})
  }
  await Promise.all(users.map(p=>p.locator('.tg-finish').waitFor({timeout:48000})))
  const last=await Promise.all(users.map(p=>arena(p).getAttribute('data-it')))
  assert.equal(new Set(last).size,1)
  const losers=[]
  for(const [i,p] of users.entries()){
    const outcome=await p.locator('.tg-medal').innerText()
    if(outcome.includes('負け'))losers.push(seats[i])
    assert.deepEqual(await p.evaluate(()=>[...Object.keys(localStorage),...Object.keys(sessionStorage)].filter(k=>/banbiyori-(tag|seat)-/.test(k))),[])
    assert.equal(await p.locator('.tg-score').count(),count)
    await shot(p,'finish-'+i)
    await tap(p.locator('.tg-finish'),'ホームに戻る')
    assert.equal(await p.locator('.resumes .link').filter({hasText:'鬼ごっこ'}).count(),0)
  }
  assert.deepEqual(losers,[last[0]])
  console.log('PASS code, QR, link, ready, input, resume, results',count,'players; tagger and only loser',Number(last[0])+1)
}

async function discard(p){
  await enter(p)
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true})))
  await p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})))
  await room(p).waitFor({state:'detached'})
  assert.equal(await p.locator('.resumes .link').count(),0)
  assert.ok(!p.url().includes('room='))
  assert.equal(await p.locator('dialog[open]').count(),0)
  const code=await enter(p)
  await room(p).locator('.tg-leave').click()
  await p.locator('.tg-confirm .danger').click()
  await room(p).waitFor({state:'detached'})
  assert.equal(await p.locator('.resumes .link').count(),0)
  assert.ok(!p.url().includes(code))
}
try{
  await trial()
  if(!remote)await discard(users[0])
  assert.deepEqual(errors,[])
}catch(error){
  if(!remote)for(const [i,p] of users.entries()){
    console.log(i,await p.locator('dialog[open]').last().innerText({timeout:900}).catch(()=>'-'))
    if(has('images'))await p.screenshot({path:'work/tag-net-'+count+'-error-'+i+'.png'})
  }
  throw error
}finally{await companion?.close();await browser.close()}
