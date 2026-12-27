import test from 'node:test'
import assert from 'node:assert/strict'
import {wall,validWall,normal,tiles,nextDora,name,meldName} from '../lib/mahjong/tiles.ts'
import {deal,firstStart,remaining} from '../lib/mahjong/model.ts'
import {score} from '../lib/mahjong/score.ts'

test('赤牌のあるポンとチー、暗槓と明槓を正しく読み分ける',()=>{
  for(const m of ['m550-','p055=','s550+','z555-'])assert.equal(meldName(m),'ポン')
  assert.equal(meldName('p34-0'),'チー')
  assert.equal(meldName('p5550'),'暗槓')
  assert.equal(meldName('m555-0'),'カン')
})

test('全136枚、赤各1、ドラの折り返し。残り69枚で東家の手番',()=>{
  const pile=wall()
  assert.equal(pile.length,136)
  assert.equal(new Set(pile.map(normal)).size,34)
  for(const t of new Set(pile.map(normal)))assert.equal(pile.filter(k=>normal(k)===t).length,4)
  for(const t of ['m0','p0','s0'])assert.equal(pile.filter(k=>k===t).length,1)
  assert.ok(validWall(pile))
  assert.equal(validWall(pile.map(normal)),false)
  assert.equal(validWall([...pile.slice(1),'z8']),false)
  assert.deepEqual(['m9','p0','s5','z4','z7'].map(nextDora),['m1','p6','s6','z1','z5'])
  assert.match(name('m0'),/赤/)
  const r=deal(firstStart(pile))
  assert.equal(remaining(r),69)
  assert.equal(r.turn,0)
  assert.deepEqual(r.hands.map(h=>h.tiles.length),[13,13,13,13])
  assert.equal(r.hands[0].draw,pile[52])
  assert.deepEqual(r.points,[25000,25000,25000,25000])
})

function example(s,draw,seat=1){
  const r=deal(firstStart())
  r.turn=seat
  r.hands[seat].tiles=tiles(s)
  r.hands[seat].draw=draw
  r.hands[seat].river.push({tile:'z2'})
  r.wall[130]='z3'
  r.wall[131]='z3'
  return r
}

test('最初のツモでは天和と地和を区別し、鳴きの後には付けない',()=>{
  for(const seat of [0,1]){
    const r=example('m12345p45677s789','m6',seat)
    r.hands[seat].river=[]
    assert.equal(score(r,seat).yaku[0].name,seat?'地和':'天和')
    r.hands[3].melds=['z777-']
    assert.equal(score(r,seat).han,2)
  }
})
test('局が進んでも実際の席に点を移す',()=>{
  const r=example('m12345p45677s789','m6')
  r.dealer=3
  r.number=3
  assert.deepEqual(score(r,1).delta,[-400,1500,-400,-700])
})
test('子の平和、ツモは親700・子400、ロンは1000点',()=>{
  const r=example('m12345p45677s789','m6')
  const win=score(r,1)
  assert.deepEqual(win.delta,[-700,1500,-400,-400])
  assert.equal(win.han,2)
  assert.equal(win.fu,20)
  assert.equal(win.points,1500)
  assert.ok(win.yaku.some(y=>y.name==='平和'))
  r.turn=3
  delete r.hands[1].draw
  assert.deepEqual(score(r,1,'m6').delta,[0,1000,0,-1000])
})

test('赤と表示牌があっても役なしのロンは認めない。立直後だけ裏を数える',()=>{
  const r=example('m12346p40677s789')
  r.turn=2
  r.wall[130]='p3'
  r.wall[131]='p6'
  assert.equal(score(r,1,'m5'),null)
  r.hands[1].riichi=1
  r.sticks=1
  r.honba=1
  const win=score(r,1,'m5')
  assert.equal(win.han,5)
  assert.deepEqual(win.delta,[0,9300,-8300,0])
  assert.equal(win.delta.reduce((a,b)=>a+b),1000)
})

test('七対子は25符、国士無双は役満。未完成の和了はない',()=>{
  const pairs=score(example('m1122p4499s66z335','z5'),1)
  assert.equal(pairs.fu,25)
  assert.equal(pairs.han,3)
  const special=score(example('m119p19s19z123456','z7'),1)
  assert.equal(special.points,32000)
  assert.ok(special.yaku.some(y=>y.name.includes('国士')))
  assert.equal(score(example('m119p19s19z123456','p2'),1),null)
})
