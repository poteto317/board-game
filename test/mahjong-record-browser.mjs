import assert from 'node:assert/strict'
import {browser,device,errors,tap,wk} from './mahjong-browser-tools.mjs'
import {actor,begin,finish,move} from '../lib/mahjong/session.ts'
import {choices} from '../lib/mahjong/actions.ts'
import {storageKey} from '../lib/mahjong/validation.ts'

try{
  const p=await device()
  let s=begin({mode:'cpu',seat:0,level:'normal',people:1})
  while(!s.match.done){
    const who=actor(s)
    const opts=choices(s.match.round,who)
    const o=opts.find(o=>o.type==='pass')??opts.find(o=>o.type==='discard')
    s=move(s,who,o.key)
  }
  const r=finish(s)
  const d=p.locator('dialog[open]').last()
  const prefix=storageKey('result-')
  await p.evaluate(([r,prefix])=>{
    for(let i=1;i<=134;i++){
      const id=i.toString(16).padStart(32,'0')
      localStorage.setItem(prefix+id,JSON.stringify({...r,id,at:r.at-i}))
    }
    localStorage.setItem(prefix+r.id,JSON.stringify({...r,points:[100000,0,0,0]}))
    window.rowReads=0
    const read=Storage.prototype.getItem
    Storage.prototype.getItem=function(key){
      if(key.startsWith(prefix))window.rowReads++
      return read.call(this,key)
    }
  },[r,prefix])
  await tap(p,'対戦成績')
  await d.getByText('成績を読み込んでいます…').waitFor()
  await tap(d,'閉じる')
  await d.waitFor({state:'detached'})
  assert.ok(await p.evaluate(()=>window.rowReads)<135)
  await tap(p,'対戦成績')
  await tap(d,'麻雀')
  const count=d.locator('.result-scope span')
  await count.waitFor({timeout:30000})
  assert.equal(await count.innerText(),'134対局')
  assert.equal(await d.locator('.past-game.mahjong').count(),10)
  await d.locator('.more-records').click()
  assert.equal(await d.locator('.past-game.mahjong').count(),20)
  await tap(d,'閉じる')
  await p.locator('.daily-open').click()
  await tap(d,'麻雀')
  await d.getByText(/自分の打牌を確認中/).waitFor()
  assert.equal(await p.evaluate(k=>localStorage.getItem(k),storageKey('study')),null)
  await tap(d,'閉じる')
  assert.deepEqual(errors,[])
  console.log('PASS',wk?'WebKit':'Chrome','cancel history, reopen 134 games, ignore corrupt entry, no partial daily plan')
}finally{await browser.close()}
