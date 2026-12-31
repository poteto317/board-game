// node --experimental-strip-types test/spectator-viewer-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fixture,button,origin,wk} from './speed-browser-tools.mjs'
import {setup,table} from './spectator-tools.mjs'
import {act,board,play} from './daifugo-fixture.mjs'
import {award} from '../lib/poker/payout.ts'
import {actorFor} from '../lib/player/access.ts'
import {publicRoomTitles} from '../lib/roomKinds.ts'

const f=await fixture(),api=setup(null,f.db)
const link=access=>origin+'/#watch='+access
const viewer=p=>p.locator('.spectator')
const leave=p=>button(p,'観戦を終了').click()
const closed=p=>viewer(p).getByText('観戦できません',{exact:true}).waitFor()
const game=(p,kind)=>p.locator('.spectator [data-game="'+kind+'"]')
async function capture(p,name){
  if(!process.argv.includes('capture'))return
  await mkdir('work/spectator-qa',{recursive:true})
  await p.screenshot({path:'work/spectator-qa/view-'+name+(wk?'-wk':'')+'.png',fullPage:true})
}
async function fit(p,kind){
  const bad=await p.evaluate(()=>{
    const exit=document.querySelector('.spectator header button')
    const rect=exit.getBoundingClientRect()
    const excess=document.documentElement.scrollWidth-innerWidth
    return {excess,exit:exit.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2))}
  })
  assert.deepEqual(bad,{excess:0,exit:true},kind+' '+JSON.stringify(p.viewportSize()))
}
async function canOpenFriends(p){
  const ready=await p.evaluate(()=>new Promise(resolve=>{
    const {port1,port2}=new MessageChannel()
    const finish=value=>{port1.close();clearTimeout(timer);resolve(value)}
    const timer=setTimeout(()=>finish(null),1000)
    port1.onmessage=e=>finish(e.data)
    navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
      origin:location.origin,data:{type:'banbiyori-can-open-friends'},ports:[port2]
    }))
  }))
  return ready
}

async function spectator(){
  const requests=[]
  const p=await f.device(null,390,844)
  p.on('request',r=>{
    if(r.url()===origin+'/api/room')requests.push(r.postDataJSON())
  })
  assert.equal(await p.getByText('観戦する',{exact:true}).count(),0)
  const h=await api.create(),{access}=await api.change(0,h,'enable')
  assert.equal(await canOpenFriends(p),true)
  await p.goto(link(access))
  await viewer(p).getByText('対戦開始を待っています',{exact:true}).waitFor()
  assert.equal(await canOpenFriends(p),false)
  await capture(p,'waiting')
  assert.equal((await api.row(h)).guest,null)
  const g=await api.join(h)
  const field=game(p,'reversi')
  await field.waitFor()
  assert.equal(await field.locator('.stone').count(),4)
  await field.locator('[data-idx="19"]').click({force:true})
  await p.keyboard.press('Enter')
  assert.equal((await api.state(h)).game.ply,0)
  const next=await api.send(0,'move',{...table(g),action:{to:19}})
  await field.locator('[data-idx="19"] .stone').waitFor()
  await capture(p,'move')
  let latest=await api.send(1,'resign',table(next))
  await viewer(p).getByText(/投了/).first().waitFor()
  await capture(p,'result')
  latest=await api.send(0,'rematch',table(latest))
  latest=await api.send(1,'rematch',table(latest))
  await viewer(p).getByText('第2戦',{exact:true}).waitFor()
  assert.equal(await field.locator('.stone').count(),4)
  await api.send(1,'resign',table(latest))
  await viewer(p).getByText(/投了/).first().waitFor()
  await api.change(0,h,'disable')
  await closed(p)
  assert.equal(await p.locator('.board-frame').count(),0)
  await capture(p,'closed')
  await api.change(0,h,'enable')
  await api.change(1,g,'allow')
  await p.reload()
  await closed(p)
  await leave(p)
  await p.locator('.lobby').waitFor()
  assert.equal(await canOpenFriends(p),true)
  assert.equal(new URL(p.url()).hash,'')
  assert.ok(requests.length>3)
  for(const req of requests)assert.deepEqual(req,{op:'watch',access})
  assert.equal(await p.locator('.resumes').count(),0)
  await p.close()
}

async function lifecycle(){
  const h=await api.create('shogi'),one=await api.change(0,h,'enable')
  const b=await api.create('chess'),two=await api.change(0,b,'enable')
  await api.join(h)
  await api.join(b)
  let block=false,respond,intercept
  const pending=new Promise(resolve=>{intercept=resolve})
  const hold=new Promise(resolve=>{respond=resolve})
  const p=await f.device(null,390,844,{after:async data=>{
    if(block&&data.op==='watch'&&data.access===one.access){intercept();await hold}
  }})
  await p.goto(link(one.access))
  await game(p,'shogi').waitFor()
  const event=type=>p.evaluate(t=>window.dispatchEvent(new Event(t)),type)
  await event('offline')
  await viewer(p).getByText('接続を確認しています',{exact:true}).waitFor()
  assert.equal(await game(p,'shogi').count(),0)
  await event('online')
  await game(p,'shogi').waitFor()
  await event('pagehide')
  await game(p,'shogi').waitFor({state:'detached'})
  block=true
  await event('pageshow')
  await pending
  await p.goto(link(two.access))
  await game(p,'chess').waitFor()
  respond()
  await p.waitForResponse(r=>r.url()===origin+'/api/room'&&r.request().postDataJSON().access===two.access)
  assert.equal(await game(p,'shogi').count(),0)
  await game(p,'chess').waitFor()
  await event('offline')
  await api.change(0,b,'disable')
  await event('online')
  await closed(p)
  await p.close()
}

async function guestSeat(){
  const p=await f.device()
  await p.locator('.game-card.reversi').click()
  await p.locator('.modes.reversi').getByText('部屋をつくる',{exact:true}).click()
  const code=(await p.locator('.room-code b').innerText()).trim()
  await button(p,'ボードゲーム ホーム').click()
  const resume=p.locator('.resumes').getByText(new RegExp(code))
  await resume.waitFor()
  const other=await api.create('mahjong'),{access}=await api.change(0,other,'enable')
  await api.join(other)
  const setPending=async pending=>{
    const r=await api.state(other)
    r.match.round.pending=pending
    await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),other.code).run()
  }
  await setPending({answers:[]})
  await p.goto(link(access))
  const table=game(p,'mahjong')
  await table.getByText('鳴き・ロンの確認中').waitFor()
  const highlighted=table.locator('section[data-turn=true]')
  assert.equal(await highlighted.count(),0)
  await setPending(undefined)
  await highlighted.waitFor()
  await leave(p)
  await resume.click()
  await p.locator('.room-code b').getByText(code,{exact:true}).waitFor()

  // A shared device must forget the same in-memory seat on a persisted return.
  await button(p,'ボードゲーム ホーム').click()
  await resume.waitFor()
  await p.goto(link(access))
  await highlighted.waitFor()
  await p.evaluate(()=>{
    window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))
  })
  await highlighted.waitFor()
  await leave(p)
  await p.locator('.lobby').waitFor()
  assert.equal(await resume.count(),0)
  await p.close()
}

async function settingUp(){
  const user={userId:'audience-new'}
  const a={user,...await actorFor(user)}
  const other=await api.create(),{access}=await api.change(0,other,'enable')
  let resume
  const held=new Promise(r=>{resume=r})
  const p=await f.device(a,390,844,{entry:'#player-name',after:async data=>{
    if(data.op==='start')await held
  }})
  await p.locator('#player-name').fill('こはく')
  const sent=p.waitForRequest(r=>r.url().endsWith('/api/player')&&r.postDataJSON()?.op==='start')
  await button(p,'この名前で始める').click()
  await sent
  await p.goto(link(access))
  await viewer(p).getByText('対戦開始を待っています',{exact:true}).waitFor()
  const completed=p.waitForResponse(r=>r.url().endsWith('/api/player')&&r.request().postDataJSON()?.op==='start')
  const requests=[]
  p.on('request',r=>{if(r.url().endsWith('/api/player'))requests.push(r.postDataJSON()?.op)})
  resume()
  await (await completed).finished()
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
  assert.deepEqual(requests,[])
  const friends=p.waitForResponse(r=>r.url().endsWith('/api/friends'))
  await leave(p)
  await p.locator('.player-button.personal').waitFor()
  await (await friends).finished()
  await p.close()
}

async function savedSeat(){
  const {a}=await api.friends()
  const own=await api.create('chess',{},a)
  const seat={code:own.code,expires:own.expires,game:{kind:'chess'}}
  const saved=await api.send(a,'save',{entries:[{key:'banbiyori-seat-v1',value:JSON.stringify(seat),revision:0}]},'player')
  assert.equal(saved.status,200)
  const records=()=>f.db.prepare('SELECT * FROM player_records WHERE owner=? ORDER BY key').bind(a.owner).all()
  const before=await records()
  const other=await api.create('memory'),{access}=await api.change(0,other,'enable')
  await api.join(other)
  const p=await f.device(a)
  await p.locator('.resumes').getByText(new RegExp(own.code)).waitFor()
  // A hash-only navigation must never reopen a second Book in the same document.
  await p.goto(link(access))
  await game(p,'memory').waitFor()
  await leave(p)
  await p.locator('.resumes').getByText(new RegExp(own.code)).waitFor()
  await p.goto(link(access))
  await game(p,'memory').waitFor()
  await p.goBack()
  await p.locator('.resumes').getByText(new RegExp(own.code)).waitFor()
  await p.goForward()
  await game(p,'memory').waitFor()
  const popup=p.waitForEvent('popup')
  await p.evaluate(()=>{window.open('about:blank')})
  const tab=await popup
  await tab.evaluate(()=>localStorage.removeItem('banbiyori-player-mode'))
  await tab.close()
  await leave(p)
  await p.locator('.lobby').waitFor()
  assert.equal(await p.locator('.player-button.personal,.resumes').count(),0)
  assert.deepEqual(await records(),before)
  // The synthetic signed-in device restores its opt-in on a full navigation.
  await p.reload()
  await p.locator('.resumes').getByText(new RegExp(own.code)).waitFor()
  const requests=[]
  await p.goto(origin+'/?room='+own.code+'&match='+'b'.repeat(32)+'&friends=1&account=out#watch='+access)
  p.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.postDataJSON()?.op)})
  await game(p,'memory').waitFor()
  await p.reload()
  await game(p,'memory').waitFor()
  assert.ok(requests.includes('watch'))
  assert.ok(requests.every(op=>op==='watch'))
  assert.deepEqual(await records(),before)
  await leave(p)
  await p.locator('.lobby').waitFor()
  assert.equal(await p.evaluate(()=>localStorage.getItem('banbiyori-player-mode')),'on')
  assert.equal(p.url(),origin+'/')
  await p.locator('.resumes').getByText(new RegExp(own.code)).waitFor()
  assert.deepEqual(await records(),before)
  await p.goto(origin+'/?room='+own.code+'#watch=')
  await closed(p)
  await leave(p)
  await p.locator('.resumes').getByText(new RegExp(own.code)).click()
  await p.locator('.room-code b').getByText(own.code,{exact:true}).waitFor()
  await p.close()
}

async function cardResults(){
  const p=await f.device(null,320,650)
  const titles=[]
  // The new fragment may commit before WebKit dispatches hashchange.
  async function reset(){
    await leave(p)
    await p.locator('.lobby').waitFor()
  }
  for(const seat of [0,1]){
    const h=await api.create('mahjong'),{access}=await api.change(0,h,'enable')
    const g=await api.join(h)
    assert.equal((await api.send(seat,'resign',table(g))).status,200)
    await p.goto(link(access))
    titles.push(await p.locator('.watch-info strong').innerText())
    await reset()
  }
  const deltas=[]
  for(const [paid,scores] of [[[1200,800],[1,2]],[[1000,1000],[1,1]],[[100,300,300],[3,2,1]]]){
    const h=await api.create('poker',{count:paid.length}),{access}=await api.change(0,h,'enable')
    await api.join(h)
    const r=await api.state(h),folded=paid.map(()=>false)
    const pay=award(paid,folded,scores,0)
    const delta=pay.won.map((n,i)=>n-paid[i])
    Object.assign(r.match,{paid,folded,stage:'done',stack:pay.won,result:{...pay,delta,showdown:true}})
    await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
    await p.goto(link(access))
    titles.push(await p.locator('.watch-info strong').innerText())
    deltas.push(await p.locator('.watch-seats small').allTextContents())
    await fit(p,'poker')
    await reset()
  }
  assert.deepEqual(titles,['1番が投了','2番が投了','2番の勝ち','引き分け','1番・2番の勝ち'])
  assert.deepEqual(deltas,[['収支 −800点','収支 ＋800点'],['収支 0点','収支 0点'],['収支 ＋200点','収支 ＋100点','収支 −300点']])
  const h=await api.create('daifugo'),{access}=await api.change(0,h,'enable')
  await api.join(h)
  const r=await api.state(h)
  const show=async match=>{
    r.match=match
    await f.db.prepare('UPDATE rooms SET state=? WHERE code=?').bind(JSON.stringify(r),h.code).run()
  }
  const cleared=play(board(['cut'],[[20,21,0,1],[8,9],[12,13],[4,5]]),[20,21])
  await show(cleared)
  await p.goto(link(access))
  const cut=p.locator('.watch-felt p').filter({hasText:'流れた札'})
  const caption=await cut.innerText()
  assert.equal(await p.locator('.watch-cards .df-face').count(),2)
  await capture(p,'eight-cut')
  await show(play(cleared,[0]))
  await cut.waitFor({state:'detached'})
  assert.equal(await p.locator('.watch-cards .df-face').count(),1)
  const eight=play(board(['cut','fourStop'],[[20,44],[4,5,12],[18,21],[6,35]]),[20])
  await show(act(eight,'fourStop',{cards:[4,5]}))
  assert.equal(await cut.innerText(),'4止め ・ 流れた札（1番）')
  assert.equal(await p.locator('.watch-info strong').innerText(),'2番の手番')
  assert.equal(caption,'8切り ・ 流れた札（1番）')
  await fit(p,'daifugo')
  await p.close()
}

async function sports(){
  const p=await f.device(null,390,844,{motion:true})
  for(const [kind,move,playing] of [
    ['billiards',{dx:1,dy:0,power:60},'がショット中'],
    ['bowling',{x:0,aim:2.5,curve:0,power:60},'が投球中']
  ]){
    const h=await api.create(kind),{access}=await api.change(0,h,'enable')
    const g=await api.join(h)
    await p.goto(link(access))
    const field=game(p,kind)
    await field.waitFor()
    if(kind==='billiards'){
      await field.locator('.watch-cloth[data-portrait=true]').waitFor()
      await p.setViewportSize({width:844,height:390})
      await field.locator('.watch-cloth[data-portrait=false]').waitFor()
      await fit(p,kind)
      await p.setViewportSize({width:390,height:844})
      await field.locator('.watch-cloth[data-portrait=true]').waitFor()
      await fit(p,kind)
    }
    assert.equal((await api.send(0,'move',{...table(g),move})).status,200)
    await field.getByText('1番'+playing,{exact:true}).waitFor()
    await capture(p,kind+'-shot')
    await field.getByText('1番'+playing,{exact:true}).waitFor({state:'detached'})
    await field.getByText(/の手番/).first().waitFor()
    assert.equal(await field.locator('[role=application]').count(),0)
    await api.change(0,h,'disable')
    await closed(p)
  }
  await p.close()
}

const layouts=[[320,640],[390,844],[415,808],[416,808],[550,740],[551,740],[719,510],[720,510],[768,1024],[1280,800]]
async function display(){
  const rooms=[]
  for(const kind of Object.keys(publicRoomTitles)){
    const h=await api.create(kind),{access}=await api.change(0,h,'enable')
    const g=await api.join(h)
    if(kind==='tag'){
      const ready=await api.send(1,'tag',{...table(g),generation:g.generation,move:{type:'ready',ready:true}})
      await api.send(0,'tag',{...table(ready),generation:h.generation,move:{type:'start'}})
    }
    if(kind==='hockey'||kind==='speed'){
      for(const [who,room] of [h,g].entries()){
        const move={type:'ready',round:1,...kind==='hockey'?{run:0}:{generation:room.generation}}
        await api.send(who,kind==='speed'?'speed':'rink',{...table(room),move})
      }
      if(kind==='speed')await f.db.prepare("UPDATE rooms SET state=json_set(state,'$.starts',?) WHERE code=?").bind(Date.now()-1000,h.code).run()
    }
    rooms.push({kind,access})
  }
  for(const [width,height] of layouts){
    // Open each device at its native size. In WebKit a rapid resize during
    // same-document navigation can still evaluate the previous CSS viewport.
    const p=await f.device(null,width,height)
    for(const {kind,access} of rooms){
      await p.goto(link(access))
      const stage=game(p,kind)
      await stage.waitFor()
      assert.ok(await stage.locator('svg,canvas,.board-frame,.watch-cards,.watch-seats').count()>0,kind)
      assert.equal(await stage.locator('button:not([disabled]):not([aria-disabled=true])').count(),0,kind)
      if(kind==='poker'){
        assert.equal(await stage.locator('.pk-slot').count(),5)
        assert.equal(await stage.locator('.df-face').count(),0)
      }
      if(kind==='daifugo'){
        assert.equal(await stage.locator('.watch-count i').count(),52)
        assert.equal(await stage.locator('.df-face').count(),0)
      }
      if(kind==='memory')assert.equal(await stage.locator('[aria-label=伏せ札]').count(),24)
      if(kind==='mahjong')assert.equal(await stage.locator('.watch-mahjong section').count(),4)
      await fit(p,kind)
      if(width===390||width===1280)await capture(p,kind+'-'+width)
    }
    await leave(p)
    await p.locator('.lobby').waitFor()
    console.log('14 games',width,height)
    await p.close()
  }
}
try{
  await spectator()
  await lifecycle()
  await guestSeat()
  await settingUp()
  await savedSeat()
  await cardResults()
  await sports()
  if(!process.argv.includes('quick'))await display()
  console.log('spectator viewer: ok',wk?'WebKit':'Chrome')
}finally{await f.close()}
