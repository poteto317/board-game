import assert from 'node:assert/strict'
import {browser,device,button,tap,bounds,errors,has,remote,url,wk} from './mahjong-browser-tools.mjs'
import {ids,presets} from '../lib/daifugo/rules.ts'

const role=(p,what)=>p.getByRole('button',{name:what}).first()
const modal=p=>p.locator('dialog[open]').last()
const table=p=>p.locator('main.df-table')
const open=async(page,mode)=>{
  await page.getByRole('button',{name:'大富豪',exact:true}).click({timeout:5000})
  await role(modal(page),mode).click()
}
const close=p=>tap(modal(p),'閉じる')
async function leave(p){
  await tap(p,'ボードゲーム ホーム')
  if(await p.locator('dialog[open]').count())await tap(modal(p),'戻る')
  await p.locator('.lobby').waitFor()
}
async function stage(p,choices=['play','ask']){
  await p.waitForFunction(opts=>opts.includes(document.querySelector('main.df-table')?.dataset.stage),choices,{timeout:45000})
  return table(p).getAttribute('data-stage')
}
async function hint(p){
  await tap(table(p),'ヒント')
  await table(p).locator('.df-hint').waitFor()
  return table(p).locator('[data-recommended="true"]').first()
}
async function human(p){
  const chosen=await hint(p)
  assert.ok(await chosen.isEnabled())
  await chosen.click()
}
async function settings(p){
  await open(p,/CPUと対戦/)
  const entry=role(p,/ローカルルール/)
  assert.equal(await p.getByRole('button',{name:/ローカルルール/}).count(),1)
  assert.match(await entry.innerText(),/にぎやか/)
  await bounds(p,'df-setup')
  assert.equal(await p.locator('.df-form .level[aria-pressed=true]').evaluate(b=>{
    const check=b.lastElementChild.getBoundingClientRect(),control=b.getBoundingClientRect()
    return check.x>=control.x&&check.right<=control.right&&check.y>=control.y&&check.bottom<=control.bottom
  }),true,'CPUの強さのチェックがボタンからはみ出した')
  await entry.click()
  const dialog=modal(p)
  const sw=name=>dialog.getByRole('switch',{name,exact:true})
  assert.equal(await dialog.getByRole('switch').count(),ids.length)
  assert.equal(await dialog.locator('[role=switch][aria-checked="true"]').count(),presets.party.length)
  for(const key of ['5飛ばし','7渡し','10捨て','11バック','Qボンバー'])assert.equal(await sw(key).getAttribute('aria-checked'),'true')
  await bounds(p,'df-rules')
  const search=dialog.getByRole('searchbox')
  await search.fill('５スキップ')
  await sw('5飛ばし').click()
  await search.fill('階段でも')
  await sw('階段でも8切り').click()
  await search.fill('')
  assert.equal(await sw('8切り').getAttribute('aria-checked'),'true')
  await tap(dialog,'適用する')
  assert.match(await entry.innerText(),/カスタム/)
  await entry.click()
  await tap(dialog,'シンプル')
  assert.equal(await dialog.locator('[role=switch][aria-checked=true]').count(),0)
  await sw('階段でも8切り').press('Space')
  assert.equal(await sw('階段').getAttribute('aria-checked'),'true')
  assert.equal(await sw('8切り').getAttribute('aria-checked'),'true')
  await tap(dialog,'ONのみ')
  assert.equal(await dialog.getByRole('switch').count(),3)
  await close(p)
  await entry.click()
  assert.equal(await sw('5飛ばし').getAttribute('aria-checked'),'false')
  await tap(dialog,'にぎやか')
  await tap(dialog,'適用する')
}
async function runCpu(p,full){
  await tap(modal(p),'3人')
  await tap(modal(p),'はじめる')
  await stage(p)
  await bounds(p,'df-cpu')
  assert.ok(await p.locator('.df-hand button').count()>0)
  assert.equal(await p.locator('.df-seat').count(),3)
  const before=await table(p).getAttribute('data-ply')
  await role(table(p),/ローカルルール/).click()
  assert.equal(await modal(p).getByRole('switch').count(),0)
  assert.match(await modal(p).innerText(),/7渡し/)
  await close(p)
  const action=await hint(p)
  await bounds(p,'df-hint')
  assert.ok(await action.isEnabled())
  await action.click()
  await p.waitForFunction(old=>document.querySelector('main.df-table')?.dataset.ply!==old,before)
  if(full){
    await tap(p,'早送り')
    for(let i=0;i<320;i++){
      const status=await stage(p,['end','play','ask'])
      if(status==='end')break
      await human(p)
    }
    await stage(p,['end'])
    assert.equal(await p.locator('.df-standings li').count(),3)
    await bounds(p,'df-end')
    await tap(p,'次のゲーム')
    await stage(p)
    assert.match(await table(p).innerText(),/第2ゲーム/)
  }
  await leave(p)
}
async function shared(p){
  await open(p,/1台で遊ぶ/)
  await tap(modal(p),'3人')
  await tap(modal(p),'3人で操作')
  await tap(modal(p),'はじめる')
  await stage(p,['curtain'])
  assert.equal(await p.locator('.df-hand button').count(),0)
  await tap(p,'手札を見る')
  await stage(p)
  assert.equal(await p.locator('.df-hand button').count(),18)
  assert.equal(await button(p,'ヒント').count(),0)
  await bounds(p,'df-shared')
  await p.locator('.df-hand button:not(:disabled)').first().press('Space')
  await tap(p,'出す')
  await stage(p,['curtain'])
  assert.equal(await p.locator('.df-hand button').count(),0)
  await leave(p)
}
async function more(p){
  await open(p,/解説付き練習/)
  await tap(modal(p),'はじめる')
  if(await stage(p,['play','note'])==='play')await human(p)
  await stage(p,['note'])
  assert.ok((await p.locator('.df-commentary').innerText()).length>10)
  await bounds(p,'df-coach')
  await tap(p,'次の手へ')
  await leave(p)
  await open(p,/チュートリアル/)
  await modal(p).locator('.tutorial-start').click()
  await modal(p).locator('.df-lesson button').first().click()
  await bounds(p,'df-lesson')
  await close(p)
}
try{
  const p=await device(has('wide')?1366:has('narrow')?320:390,has('wide')?870:has('narrow')?650:844)
  await bounds(p,'df-lobby')
  await settings(p)
  await runCpu(p,!remote&&!has('quick')&&!has('offline')&&!url.startsWith('file:'))
  await shared(p)
  await more(p)
  assert.deepEqual(await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('daifugo'))),[])
  assert.deepEqual(errors,[])
  console.log('大富豪・ルール、操作、交代、練習、例題 OK',wk?'WebKit':'Chrome')
}finally{await browser.close()}
