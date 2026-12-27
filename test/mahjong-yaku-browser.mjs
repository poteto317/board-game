import assert from 'node:assert/strict'
import {browser,wk,tap,bounds,device,errors,has,remote} from './mahjong-browser-tools.mjs'
import {catalog} from '../lib/mahjong/yaku.ts'
import {name} from '../lib/mahjong/tiles.ts'

const faces=loc=>loc.locator('.mj-face').evaluateAll(els=>els.map(e=>e.getAttribute('aria-label')))
async function fits(p,tag){
  const extra=await p.locator('dialog[open]').last().evaluate(d=>[d,...d.querySelectorAll('.yk-card,.yk-groups,.yk-hand,.yk-filters,.yk-content')].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>el.className))
  assert.deepEqual(extra,[],tag)
}
async function open(p){
  await tap(p,'麻雀')
  await tap(p,'役一覧')
  await p.locator('.yk-index').waitFor()
}
async function back(p){
  await p.evaluate(()=>window.banbiyoriBack())
  await p.locator('.yk-detail').waitFor({state:'detached'})
}
async function detail(p,y){
  await p.locator('.yk-card').filter({hasText:y.reading}).filter({has:p.getByText(y.name,{exact:true})}).first().click()
  const d=p.locator('.yk-detail')
  await d.waitFor()
  assert.ok((await d.innerText()).includes(y.tip))
  const hand=d.locator('.yk-groups')
  const groups=y.example.groups
  assert.deepEqual(await faces(hand),groups.flatMap(g=>g.items.map(name)),y.name)
  assert.equal(await hand.locator('.yk-focus').count(),groups.filter(g=>g.focus).length)
  await fits(p,y.name)
  if(y.name==='天和'){
    assert.equal(await d.getByRole('button',{name:'あと1枚'}).count(),0)
    assert.match(await d.innerText(),/配牌/)
  }else{
    await tap(d,'あと1枚')
    assert.deepEqual(await faces(hand),groups.flatMap(g=>g.items.filter((_,i)=>i!==g.win).map(name)),y.name)
    assert.equal(await hand.locator('.yk-gap').count(),1)
    if(y.name==='国士無双十三面')await bounds(p,'yaku-wait')
    await tap(d,'完成形')
    assert.deepEqual(await faces(hand),groups.flatMap(g=>g.items.map(name)))
  }
  if(y.name==='役牌')assert.deepEqual(await faces(d.locator('.yk-dragons')),['白','白','白','發','發','發','中','中','中'])
}

try{
  const p=await device()
  await open(p)
  const cards=p.locator('.yk-card'),list=p.locator('.yk-list')
  assert.equal(await cards.count(),43)
  assert.equal(await cards.locator('svg.mj-face:first-child').count(),43)
  const summary=await cards.evaluateAll(els=>els.map(e=>[
    e.innerText,e.querySelectorAll('.mj-face').length]))
  for(const [i,y] of catalog.entries()){
    const [text,count]=summary[i]
    assert.ok(text.includes(typeof y.han==='number'?y.han+'翻':y.han),y.name+'の翻数')
    assert.equal(count,y.example.groups.find(g=>g.focus).items.length,y.name+'の見本')
  }
  await bounds(p,'yaku-index')
  await fits(p,'index')
  await tap(p,'基本の形')
  const d=p.locator('.yk-detail')
  assert.match(await d.innerText(),/七対子/)
  assert.match(await d.innerText(),/国士無双/)
  assert.equal((await faces(d.locator('.yk-basic-hand'))).length,14)
  await fits(p,'basics')
  await bounds(p,'yaku-basics')
  await back(p)
  await tap(p,'ドラ')
  assert.match(await d.innerText(),/ドラだけでは上がれません/)
  assert.match(await d.innerText(),/数え役満/)
  assert.ok((await faces(d)).includes('赤五筒'))
  await fits(p,'dora')
  await bounds(p,'yaku-dora')
  await back(p)
  await tap(p,'入門')
  assert.equal(await cards.count(),8)
  await tap(p,'門前限定')
  assert.equal(await cards.count(),16)
  await tap(p,'鳴ける')
  assert.equal(await cards.count(),27)
  const search=p.getByRole('searchbox')
  await search.fill('いっつー')
  assert.equal(await cards.count(),1)
  assert.match(await cards.innerText(),/一気通貫/)
  await cards.click()
  assert.match(await d.innerText(),/鳴くと1翻/)
  await p.keyboard.press('Escape')
  await d.waitFor({state:'detached'})
  assert.equal(await search.inputValue(),'いっつー')
  assert.equal(await cards.count(),1)
  await search.fill('見つからない')
  assert.equal(await cards.count(),0)
  await tap(p,'絞り込みを解除')
  assert.equal(await cards.count(),43)
  await tap(p,'役満')
  assert.equal(await cards.count(),15)
  await list.evaluate(e=>{e.scrollTop=e.scrollHeight})
  const bottom=await list.evaluate(e=>e.scrollTop)
  assert.ok(bottom>100)
  await cards.last().click()
  await back(p)
  assert.ok(Math.abs(await list.evaluate(e=>e.scrollTop)-bottom)<4)
  await tap(p,'すべて')
  const samples=has('quick')||remote?catalog.filter(y=>['役牌','四槓子','七対子','国士無双十三面'].includes(y.name)):catalog
  for(const y of samples){
    await detail(p,y)
    if(['役牌','四槓子','平和','国士無双十三面'].includes(y.name))await bounds(p,'yaku-view-'+catalog.indexOf(y))
    await back(p)
  }
  await tap(p,'閉じる')
  await p.locator('.modes.mahjong').waitFor()
  if(!remote&&!has('quick'))for(const [width,height] of [[320,568],[844,390],[1280,800]]){
    const q=await device(width,height)
    await open(q)
    await fits(q,'index '+width)
    await bounds(q,'yaku-index-'+width)
    for(const y of catalog.filter(y=>['四槓子','国士無双十三面','役牌','清一色','七対子'].includes(y.name))){
      await detail(q,y)
      if(y.name==='四槓子')await bounds(q,'yaku-kans-'+width)
      await back(q)
    }
    await q.context().close()
  }
  assert.deepEqual(errors,[])
  console.log('OK',wk?'WebKit':'Chrome',samples.length,'役一覧・牌・検索・詳細・戻る')
}finally{await browser.close()}
