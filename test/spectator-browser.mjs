// node --experimental-strip-types test/spectator-browser.mjs [webkit] [capture]
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {fixture,button,origin,wk} from './speed-browser-tools.mjs'
import {setup} from './spectator-tools.mjs'

const f=await fixture()
const shot=async(p,name)=>{
  if(!process.argv.includes('capture'))return
  await mkdir('work/spectator-qa',{recursive:true})
  await p.screenshot({path:'work/spectator-qa/'+name+(wk?'-wk':'')+'.png'})
}
const settings=p=>p.getByRole('dialog',{name:'観戦設定'})
const open=async(p,label='観戦 OFF')=>{
  await button(p,label).click()
  await settings(p).waitFor()
}
const close=p=>settings(p).getByRole('button',{name:'閉じる'}).click()
const choose=async(p,label)=>settings(p).getByRole('button',{name:label,exact:true}).click()
const create=async(p,kind)=>{
  await p.locator('.game-card.'+kind).click()
  await p.locator('.modes.'+kind).getByText('部屋をつくる',{exact:true}).click()
  return (await p.locator(kind==='tag'?'.tg-wait .room-code':'.room-code b').innerText()).trim()
}
const join=async(p,code)=>{
  await p.locator('.join-section input').fill(code)
  await button(p,'参加する').click()
  await p.locator('.lobby').waitFor({state:'hidden'})
}
async function numbered(){
  const a=await f.device(),b=await f.device(null,320,660)
  const code=await create(a,'reversi')
  await open(a)
  await choose(a,'観戦をONにする')
  await choose(a,'観戦リンクをコピー')
  const first=await a.evaluate(()=>window.shared)
  assert.match(first.slice(origin.length),/^\/#watch=[a-f0-9]{32}$/)
  assert.equal(new URL(first).search,'')
  assert.equal(await a.getByText('観戦リンクを持つ人だけ',{exact:true}).count(),1)
  await close(a)
  await join(b,code)
  await open(b,'観戦 ON')
  assert.equal(await settings(b).getByRole('button',{name:'観戦をOFFにする'}).count(),0)
  await close(b)
  await open(a,'観戦 ON')
  await choose(a,'観戦をOFFにする')
  await choose(a,'同意を求める')
  await settings(a).getByText(/0\s*\/\s*1/).waitFor()
  await open(b,'観戦の確認')
  await shot(b,'consent')
  await close(b)
  await open(b,'観戦の確認')
  await choose(b,'拒否する')
  await close(b)
  await settings(a).getByText(/見送り/).first().waitFor()
  await choose(a,'同意を求める')
  await choose(a,'申請を取り消す')
  await choose(a,'同意を求める')
  await open(b,'観戦の確認')
  await choose(b,'同意する')
  await close(b)
  await choose(a,'観戦リンクをコピー')
  assert.notEqual(await a.evaluate(()=>window.shared),first)
  await shot(a,'sharing')
  await close(a)
  await button(b,'観戦 ON').waitFor()
  await a.close()
  await b.close()
}
async function interrupted(){
  const written=[]
  const p=await f.device(null,360,740,{after:(data,res)=>{
    if(data.op==='audience'&&data.decision&&res.ok){
      written.push(data.decision)
      return 'drop'
    }
  }})
  await create(p,'reversi')
  await button(p,'観戦 OFF').press('Enter')
  await choose(p,'観戦をONにする')
  await p.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw new Error('not allowed')}})
  await choose(p,'観戦リンクをコピー')
  await settings(p).getByText('上のリンクを選択してコピーしてください。').waitFor()
  const field=settings(p).getByRole('textbox',{name:'観戦リンク'})
  await field.focus()
  const url=await field.inputValue()
  assert.equal(await field.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),url)
  const access=new URL(url).hash.slice('#watch='.length)
  const api=setup(null,f.db)
  assert.equal((await api.watch(access)).status,200)
  await p.keyboard.press('Escape')
  await settings(p).waitFor({state:'detached'})
  assert.ok(await button(p,'観戦 ON').evaluate(el=>el===document.activeElement))
  await p.keyboard.press('Enter')
  await choose(p,'観戦をOFFにする')
  await settings(p).getByText('観戦はOFFです',{exact:true}).waitFor()
  assert.equal((await api.watch(access)).status,404)
  assert.deepEqual(written,['enable','disable'])
  await p.close()
}

async function tables(){
  const api=setup(null,f.db)
  const {a,b,c}=await api.friends()
  for(const kind of ['mahjong','daifugo','poker']){
    console.log('table',kind)
    const room=await api.create(kind,{people:3},a)
    const host=await f.device(a,390,844)
    const left=await f.device(b,320,640)
    const right=await f.device(c,768,1024)
    for(const p of [host,left,right])await join(p,room.code)
    for(const p of [host,left,right])await p.locator('.mj-table,.df-table,.pk-table').waitFor()
    await open(host)
    await choose(host,'同意を求める')
    await settings(host).getByText(/0\s*\/\s*2/).waitFor()
    await button(left,'観戦の確認').waitFor()
    await shot(left,kind+'-request')
    await open(left,'観戦の確認')
    await choose(left,'同意する')
    await settings(host).getByText(/1\s*\/\s*2/).waitFor()
    assert.equal(await settings(host).locator('input').count(),0)
    await open(right,'観戦の確認')
    await choose(right,'同意する')
    await choose(host,'観戦リンクをコピー')
    await settings(left).getByText('観戦を許可しています').waitFor()
    assert.equal(await settings(left).locator('input').count(),0)
    await choose(host,'観戦をOFFにする')
    await settings(right).getByText('観戦はOFFです').waitFor()
    for(const p of [host,left,right])await p.close()
  }
}

async function replacedSeat(p,code){
  // A different tab took the host seat while this tab still shows the result.
  await f.db.prepare("UPDATE rooms SET state=json_set(state,'$.controllers[0]',?) WHERE code=?")
    .bind('f'.repeat(32),code).run()
  await p.evaluate(()=>window.dispatchEvent(new Event('online')))
  await open(p,'観戦 未確認')
  await settings(p).getByRole('alert').filter({hasText:'別の画面'}).waitFor()
  const requests=[]
  p.on('request',r=>{
    if(r.url()===origin+'/api/room'&&r.postDataJSON()?.op==='audience')requests.push(r.url())
  })
  await p.evaluate(()=>{
    window.dispatchEvent(new Event('online'))
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await p.waitForTimeout(3300)
  assert.equal(requests.length,0,'古い席からは画面復帰時も定期的な照会も行わない')
  assert.equal(await settings(p).getByRole('button',{name:'再確認'}).count(),0)
}

async function arena(kind){
  console.log('arena',kind)
  const a=await f.device(null,390,844),b=await f.device(null,320,640)
  const code=await create(a,kind)
  await join(b,code)
  if(kind==='speed'){
    await button(a,'対戦メニュー').click()
    await button(a,'投了する').click()
    for(const p of [a,b])await p.locator('.sp-end').waitFor()
  }else if(kind==='tag'){
    await button(b,'準備完了').click()
    await button(a,'試合開始').click()
    for(const p of [a,b])await p.locator('.tag-arena').waitFor()
  }else if(kind==='hockey'){
    for(const p of [a,b])await button(p,'準備完了').click()
    for(const p of [a,b])await p.locator('.hk-arena[data-status=playing]').waitFor()
  }else{
    for(const p of [a,b])await p.locator('.mm-game').waitFor()
  }
  await shot(b,kind+'-before')
  await open(a)
  await choose(a,'同意を求める')
  await close(a)
  await button(b,'観戦の確認').waitFor()
  await shot(b,kind+'-request')
  const fits=await button(b,'観戦の確認').evaluate(el=>{
    const box=el.getBoundingClientRect()
    return box.left>=0&&box.right<=innerWidth&&box.height>=32&&el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
  })
  assert.ok(fits,kind+' consent button is visible')
  await open(b,'観戦の確認')
  await choose(b,'同意する')
  await close(b)
  if(kind==='tag'){
    // Fast-forward the match clock in the isolated database.
    await f.db.prepare("UPDATE rooms SET state=json_set(state,'$.started',?) WHERE code=?").bind(Date.now()-95000,code).run()
    for(const p of [a,b])await p.locator('.tg-finish').waitFor()
  }
  await open(a,'観戦 ON')
  await choose(a,'観戦をOFFにする')
  await close(a)
  await button(b,'観戦 OFF').waitFor()
  if(kind==='speed')await replacedSeat(a,code)
  await a.close()
  await b.close()
}
try{
  const only=process.argv.find(a=>a.startsWith('only='))?.slice(5).split(',')
  if(!only||only.includes('numbered'))await numbered()
  if(!only||only.includes('interrupted'))await interrupted()
  if(!only||only.includes('tables'))await tables()
  for(const kind of only??['billiards','bowling','memory','speed','tag','hockey']){
    if(!['numbered','interrupted','tables'].includes(kind))await arena(kind)
  }
  console.log('spectator controls: ok',wk?'WebKit':'Chrome')
}finally{await f.close()}
