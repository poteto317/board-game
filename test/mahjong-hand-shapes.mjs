import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,firstStart} from '../lib/mahjong/model.ts'
import {view} from '../lib/mahjong/view.ts'
import {copies,kinds,normal,tiles,validWall} from '../lib/mahjong/tiles.ts'
import {visibleCounts,visibleTiles} from '../lib/mahjong/advice.ts'
import {fitHand,handShapes,handStock} from '../lib/mahjong/handShapes.ts'

function table(text,draw='z7',melds=[]){
  const r=deal(firstStart())
  r.hands[0]={...r.hands[0],tiles:tiles(text),draw,melds}
  r.wall[130]='z4'
  return r
}
const groups=text=>text.split(' ').map(tiles)
const has=(shapes,group)=>shapes.some(shape=>shape.some(g=>g.join()===tiles(group).join()))

test('牌種ごとの現物を合わせると正しい山になる。取り出した牌はほかの手牌と共有しない',()=>{
  assert.ok(validWall(kinds.flatMap(copies)))
  for(const kind of kinds){
    const pile=copies(kind)
    assert.equal(pile.length,4)
    assert.ok(pile.every(t=>normal(t)===kind))
    pile.pop()
    assert.equal(copies(kind).length,4)
  }
})

test('手持ちの位置を1度ずつ使い、白を2枚残して白1枚を足す',()=>{
  const v=view(table('m123p456s789z3355'),0)
  const stock=handStock(v)
  const match=fitHand(stock,groups('z33 m123 s789 z555 p456'))
  assert.deepEqual(match.missing,['z5'])
  assert.deepEqual(match.spare,[13])
  assert.deepEqual(match.groups[3],[{tile:'z5',index:11},{tile:'z5',index:12},{tile:'z5'}])
  assert.deepEqual(match.groups.flat().filter(p=>p.index!==undefined).map(p=>p.index).sort((a,b)=>a-b),Array.from({length:13},(_,i)=>i))
  assert.ok(has(handShapes(v),'z555'))
})

test('鳴かれた牌は副露で1回だけ数え、赤五しか残っていなければ赤五を使う',()=>{
  const r=table('m46p123456s789z33')
  r.hands[1].river=[{tile:'m5',called:true}]
  r.hands[2].melds=['m55-5']
  const v=view(r,0)
  assert.equal(visibleCounts(v).get('m5'),3)
  assert.deepEqual(handStock(v).unseen.get('m5'),['m0'])
  const goal=groups('m456 p123 p456 s789 z33')
  assert.deepEqual(fitHand(handStock(v),goal).missing,['m0'])
  r.wall[130]='m0'
  const after=view(r,0)
  assert.equal(fitHand(handStock(after),goal),undefined)
  assert.ok(!has(handShapes(after),'m456'))
})

test('赤を残して余分な通常五を選ぶ。手放す牌は未知に戻さない',()=>{
  const r=table('m456p123456s789z3','m0')
  r.hands[2].river=[{tile:'m5'},{tile:'m5'}]
  const stock=handStock(view(r,0))
  const m=fitHand(stock,groups('m456 p123 p456 s789 z33'))
  assert.equal(m.groups[0][1].tile,'m0')
  assert.deepEqual(m.spare,[1])
  assert.equal(fitHand(stock,groups('m55'),1),undefined)
  assert.deepEqual(fitHand(stock,groups('m456'),13).groups[0][1],{tile:'m5',index:1})
})

test('加槓の4枚目は返答中と確定後、誰から見ても1度だけ数える',()=>{
  const r=table('m123p456s789z3','z5',['z555-'])
  r.turn=0
  for(const h of r.hands.slice(1))h.tiles=tiles('m123p123s123z1166')
  r.last={seat:0,type:'kakan',tile:'z5',meld:'z555-5'}
  r.pending={added:'z555-5',tile:'z5',answers:['',null,'','']}
  for(const seat of [0,1,2,3])assert.equal(visibleTiles(view(r,seat)).filter(t=>t==='z5').length,4)
  delete r.pending
  r.hands[0].draw='m7'
  r.hands[0].melds=['z555-5']
  for(const seat of [0,1,2,3])assert.deepEqual(handStock(view(r,seat)).unseen.get('z5'),[])
})

test('副露は組み替えずに必要な組数を減らし、暗槓済みの5枚目は使わない',()=>{
  const v=view(table('m12p456s456z11','z7',['m3333']),0)
  const shapes=handShapes(v)
  assert.ok(shapes.length)
  for(const groups of shapes){
    assert.equal(groups.length,4)
    assert.ok(!groups.flat().includes('m3'))
    assert.ok(fitHand(handStock(v),groups))
  }
  assert.ok(!has(handShapes(view(table('p345678s456z5','z7',['z555-']),0)),'z555'))
})

test('七対子は異なる7種、国士無双は端と字牌の13種。通常形だけに絞らない',()=>{
  const seven=handShapes(view(table('m1122p4466s99z336'),0)).find(g=>g.length===7)
  assert.ok(seven.every(g=>g.length===2&&g[0]===g[1]))
  assert.equal(new Set(seven.flat()).size,7)
  const orphans=view(table('m119p19s19z123456','m4'),0)
  const unique=handShapes(orphans).find(g=>g.length===13)
  assert.deepEqual([...new Set(unique.flat())].sort(),tiles('m19p19s19z1234567'))
  assert.deepEqual(fitHand(handStock(orphans),unique).missing,['z7'])
})

test('連番・同じ牌の3枚組・三色・一気通貫の各案を探索量の上限内で作る',()=>{
  const series=[['m234p234s24z11556','m234 p234 s234'],['m12345679p345z77','m123 m456 m789']]
  for(const [h,required] of series){
    const v=view(table(h,'s8'),0)
    const possible=handShapes(v)
    assert.ok(possible.some(g=>required.split(' ').every(x=>has([g],x))))
    assert.ok(possible.length<=100)
    for(const shape of possible)assert.equal(shape.flat().map(normal).length,14)
  }
  const sets=handShapes(view(table('m333p888s4466z335'),0))
  assert.ok(sets.some(g=>g.length===5&&g.every(group=>new Set(group).size===1)))
})
