import assert from 'node:assert/strict'
import {firstStart} from '../lib/mahjong/model.ts'
import {newMatch} from '../lib/mahjong/match.ts'
import {begin,pack} from '../lib/mahjong/session.ts'
import {storageKey} from '../lib/mahjong/validation.ts'
import {tiles,wall} from '../lib/mahjong/tiles.ts'

export function fixture(hand,afterKan){
  const pile=wall().sort()
  const held=tiles(hand)
  assert.equal(held.length,14)
  for(const t of [...held,...(afterKan?[afterKan]:[])]){
    assert.ok(pile.includes(t))
    pile.splice(pile.indexOf(t),1)
  }
  const ordered=[...held.slice(0,13),...pile.slice(0,39),held[13],...pile.slice(39)]
  if(afterKan)ordered.push(afterKan)
  return firstStart(ordered)
}
export async function restoreFixture(p,mode,hand,afterKan){
  return restoreTable(p,mode,fixture(hand,afterKan))
}
export async function restoreTable(p,mode,start){
  const session=begin({mode,level:'normal',seat:0,people:mode==='shared'?4:1},newMatch('single',start))
  await p.evaluate(([key,state])=>localStorage.setItem(key,JSON.stringify(state)),[storageKey(mode),pack(session)])
  await p.reload({waitUntil:'domcontentloaded'})
  await p.locator('.resumes button').filter({hasText:/麻雀/}).first().click()
  await p.locator(mode==='shared'?'.mj-curtain':'.mj-rack').waitFor()
}
