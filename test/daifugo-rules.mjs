import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,ids,presets,toggle,validRules,matching,ruleName} from '../lib/daifugo/rules.ts'
import {rank,face,label,deckSize,shuffle,sorted,suit} from '../lib/daifugo/cards.ts'

test('全項目に独立したスイッチ・見出し・説明があり、変更前の一覧を保つ',()=>{
  assert.ok(ids.length>=114)
  assert.equal(new Set(ids.map(ruleName)).size,ids.length)
  for(const id of ids){
    assert.ok(catalog[id].category && catalog[id].body.length>8,id)
    const before=['fall'].filter(x=>x!==id)
    const next=toggle(Object.freeze(before),id,true)
    assert.ok(next.includes(id)&&validRules(next),id)
    assert.deepEqual(toggle(next,id,true),next)
    const stopped=toggle(next,id,false)
    assert.ok(!stopped.includes(id)&&validRules(stopped),id)
    assert.ok(before.every(key=>stopped.includes(key)),id)
  }
  assert.deepEqual(presets.simple,[])
  assert.ok(presets.standard.includes('cut')&&presets.standard.includes('fall'))
  assert.ok(['five','give','trash','jack','bomb'].every(k=>presets.party.includes(k)))
  assert.ok(Object.values(presets).every(validRules))
})
test('個別選択の前提・排他・再選択、保存できない構成',()=>{
  assert.equal(validRules(['run8']),false)
  assert.deepEqual(toggle(toggle([],'run8',true),'cut',false),['stairs'])
  const advanced=toggle(['club'],'force3',true)
  assert.deepEqual(toggle(advanced,'diamond',true).sort(),['diamond','force3'])
  const withPower=toggle(['joker','wild','super'],'absolute',true)
  assert.ok(!withPower.includes('super'))
  assert.deepEqual(toggle(withPower,'joker',false),[])
  for(const bad of [null,undefined,true,{},[null],['cut','cut'],['club','diamond'],['__proto__'],['toString'],['bombJ'],[['cut']],['foo'],[3],new Array(9)])
    assert.equal(validRules(bad),false,String(bad))
  assert.ok(matching('５スキップ').includes('five'))
  assert.deepEqual(matching('やぎり'),['cut'])
  assert.ok(matching('Ｊバック').includes('jack'))
  assert.ok(matching('下克上').includes('overthrow'))
})
test('札の形と数字、ジョーカー0〜2枚を重複なく配れる',()=>{
  assert.equal(rank(48),15)
  assert.equal(suit(2),2)
  assert.equal(face(14),'A')
  assert.equal(label(0),'♠3')
  assert.equal(label(50),'♦2')
  assert.equal(label(51),'♣2')
  assert.match(label(52),/ジョーカー/)
  for(const [i,r] of [[],['joker'],['joker','double']].entries()){
    assert.equal(deckSize(r),52+i)
    assert.deepEqual(sorted(shuffle(52+i)),Array.from({length:52+i},(_,n)=>n))
  }
})
