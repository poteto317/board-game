import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,firstStart,remaining,seats} from '../lib/mahjong/model.ts'
import {tiles,wall} from '../lib/mahjong/tiles.ts'
import {choices,waits,furiten} from '../lib/mahjong/actions.ts'
import {apply} from '../lib/mahjong/round.ts'
import {newMatch,step,finishRound,nextRound,standing} from '../lib/mahjong/match.ts'
import {branch,replay} from '../lib/mahjong/record.ts'

const loners='m147p147s147z1234'
function setup(text,draw,others=[]){
  const r=deal(firstStart())
  r.hands.forEach((h,i)=>h.tiles=tiles(i?others[i-1]??loners:text))
  r.hands[0].draw=draw
  r.wall[130]='z3'
  r.wall[131]='z3'
  for(const h of r.hands)assert.equal(h.tiles.length,13)
  return r
}
const option=(r,seat,type)=>choices(r,seat).find(o=>o.type===type)
const play=(r,seat,type)=>apply(r,seat,option(r,seat,type).key)
const keys=(r,s=0)=>choices(r,s).map(o=>o.key)

test('自分の番だけ合法な1枚を切る。同じ5の手出し・赤・ツモ切りを分ける',()=>{
  const r=setup('m056p134s379z1234','m5')
  const before=JSON.stringify(r)
  assert.deepEqual(keys(r,1),[])
  assert.throws(()=>apply(r,1,'discard:m5'))
  assert.throws(()=>apply(r,0,'discard:p9'))
  const red=apply(r,0,'discard:m0')
  const black=apply(r,0,'discard:m5_')
  const hand=apply(r,0,'discard:m5')
  assert.equal(red.hands[0].tiles.includes('m0'),false)
  assert.equal(black.hands[0].river[0].drawn,true)
  assert.equal(hand.hands[0].river[0].drawn,false)
  assert.equal(hand.turn,1)
  assert.equal(remaining(hand),68)
  assert.equal(JSON.stringify(r),before)
  assert.throws(()=>apply(hand,0,'discard:m0'))
})

test('宣言牌にロンがなければ立直。残り枚数・持ち点とツモ切りを守る',()=>{
  const r=setup('m12345p45677s789','z7')
  assert.ok(keys(r).includes('riichi:z7_'))
  const p=apply(r,0,'riichi:z7_')
  assert.equal(p.hands[0].riichi,2)
  assert.deepEqual([p.points[0],p.sticks],[24000,1])
  p.turn=0
  p.hands[0].draw='z3'
  assert.deepEqual(keys(p),['discard:z3_'])
  r.points[0]=900
  assert.ok(!option(r,0,'riichi'))
  r.points[0]=1000
  r.cursor=119
  assert.ok(!option(r,0,'riichi'))
  r.cursor=118
  assert.ok(option(r,0,'riichi'))
})

test('チーは上家だけ。ポンを優先し、同じ牌と筋の食い替えを禁止',()=>{
  const r=setup(loners,'s3',['m147p147z123s1247','m147p147z123s3379'])
  const p=apply(r,0,'discard:s3_')
  assert.ok(option(p,1,'chi'))
  assert.ok(!option(p,2,'chi'))
  const wait=play(p,2,'pon')
  assert.equal(wait.turn,0)
  assert.deepEqual(keys(wait,2),[])
  assert.throws(()=>play(wait,2,'pass'))
  const pon=play(wait,1,'chi')
  assert.equal(pon.turn,2)
  assert.equal(pon.hands[0].river[0].called,true)
  assert.equal(pon.hands[2].tiles.length,11)
  assert.equal(pon.hands[2].melds.length,1)
  assert.equal(pon.hands[2].draw,undefined)
  assert.ok(!keys(pon,2).some(k=>k.startsWith('riichi')))
  const chi=play(play(p,2,'pass'),1,'chi')
  assert.equal(chi.turn,1)
  assert.ok(!keys(chi,1).includes('discard:s3'))
  const swap=setup(loners,'s1',['m147p147z123s2347'])
  const called=play(apply(swap,0,'discard:s1_'),1,'chi')
  assert.ok(!keys(called,1).includes('discard:s4'))
})

test('ロンはポンより優先し、立直宣言にロンなら棒を出さない。二人ロンは頭ハネ',()=>{
  const ready='m12345p45677s789'
  const p=apply(setup(ready,'m6',[ready,'m66p147s147z12345',ready]),0,'riichi:m6_')
  assert.ok(option(p,2,'pon'))
  const done=play(play(play(p,2,'pon'),3,'ron'),1,'ron')
  assert.equal(done.result.win.seat,1)
  assert.deepEqual(done.result.win.yaku,[{name:'平和',han:1}])
  assert.deepEqual(done.points,[24000,26000,25000,25000])
  assert.equal(done.sticks,0)
})

test('捨てた牌以外の待ちもフリテン。見逃しは同巡、立直なら継続',()=>{
  const ready='m12345p45677s789'
  const r=setup(loners,'m6',[ready])
  assert.deepEqual(waits(r.hands[1]),['m3','m6'])
  r.hands[1].river=[{tile:'m3',called:true}]
  assert.equal(furiten(r.hands[1]),true)
  assert.ok(!option(apply(r,0,'discard:m6_'),1,'ron'))
  for(const riichi of [0,1]){
    const a=setup(loners,'m6',[loners,ready])
    a.hands[2].riichi=riichi
    const b=play(apply(a,0,'discard:m6_'),2,'pass')
    assert.equal(b.hands[2].blocked,true)
    b.hands[1].draw='z6'
    const c=apply(b,1,'discard:z6_')
    assert.equal(c.turn,2)
    assert.equal(c.hands[2].blocked,!!riichi)
  }
})

test('暗槓、大明槓、加槓で嶺上牌とドラが増える。槍槓は加槓を止める',()=>{
  const r=setup('m111p147s147z1234','m1')
  const p=play(r,0,'ankan')
  assert.equal(p.kans,1)
  assert.equal(p.hands[0].draw,p.wall[135])
  assert.equal(p.rinshan,true)
  assert.equal(remaining(p),68)
  const meld=setup(loners,'p8',['m147p888s147z1234'])
  const open=play(apply(meld,0,'discard:p8_'),1,'kan')
  assert.equal(open.kans,1)
  assert.equal(open.turn,1)
  const k=setup(loners,'m6',['m12345p45677s789'])
  k.hands[0].melds=['m666-']
  k.hands[0].tiles=tiles('m147p147s147z1')
  const rob=play(k,0,'kakan')
  assert.deepEqual(keys(rob,1),['ron','pass'])
  assert.ok(play(rob,1,'ron').result.win.yaku.some(y=>y.name==='槍槓'))
  const made=play(rob,1,'pass')
  assert.equal(made.kans,1)
  assert.equal(made.hands[0].melds[0],'m666-6')
})

test('九種九牌、四風連打、四家立直、四槓散了と荒牌テンパイ精算',()=>{
  const nine=setup('m19p19s19z1234567','m4')
  assert.equal(play(nine,0,'abort').result.reason,'九種九牌')
  const r=setup(loners,'z2')
  for(const h of r.hands.slice(1))h.river=[{tile:'z2'}]
  assert.equal(apply(r,0,'discard:z2_').result.reason,'四風連打')
  const four=setup('m12345p45677s789','z7')
  for(const h of four.hands.slice(1))h.riichi=1
  assert.equal(apply(four,0,'riichi:z7_').result.reason,'四家立直')
  const q=setup(loners,'z7')
  q.kans=4
  q.hands.forEach(h=>{h.melds=['m2222'];h.tiles=h.tiles.slice(0,10)})
  assert.equal(apply(q,0,'discard:z7_').result.reason,'四槓散了')
  const end=setup('m12345p45677s789','z7')
  end.cursor=122
  const done=apply(end,0,'discard:z7_')
  assert.deepEqual(done.result.tenpai,[0])
  assert.deepEqual(done.points,[28000,24000,24000,24000])
})

test('複数の人の4つ目のカンは捨て牌へのロンだけ待ち、和了しなければ流局',()=>{
  const make=()=>{
    const r=setup(loners,'z5')
    r.kans=4
    r.hands.forEach((h,i)=>{
      h.melds=['m2222','p2222','s2222','z7777'].slice(i,i+1)
      h.tiles=tiles('m147p147s147z1')
    })
    return r
  }
  const r=make()
  r.hands[1].tiles=tiles('m147p147s14z55')
  assert.equal(apply(r,0,'discard:z5_').result.reason,'四槓散了')
  const win=make()
  win.hands[1].tiles=tiles('m456p456s456z5')
  const p=apply(win,0,'discard:z5_')
  assert.deepEqual(keys(p,1),['ron','pass'])
  assert.equal(apply(p,1,'ron').result.reason,'ロン')
  assert.equal(apply(p,1,'pass').result.reason,'四槓散了')
  const alone=make()
  alone.hands[0].melds=alone.hands.flatMap(h=>h.melds)
  alone.hands[0].tiles=tiles('z1')
  for(const h of alone.hands.slice(1)){h.melds=[];h.tiles=tiles(loners)}
  alone.hands[1].tiles=tiles('m147p147s147z1255')
  assert.ok(option(apply(alone,0,'discard:z5_'),1,'pon'))
})

test('自分の面子で使い切った5枚目を待ち・リーチ・流局に含めない',()=>{
  const r=setup(loners,'z7')
  r.hands[0].melds=['m3333']
  r.hands[0].tiles=tiles('m12p456s456z11')
  r.kans=1
  assert.deepEqual(waits({...r.hands[0],draw:undefined}),[])
  assert.ok(!keys(r).includes('riichi:z7_'))
  r.cursor=121
  const done=apply(r,0,'discard:z7_')
  assert.deepEqual(done.result.tenpai,[])
  assert.deepEqual(done.points,[25000,25000,25000,25000])
  const wait=(set,hand)=>waits({...r.hands[0],melds:[set],tiles:tiles(hand),draw:undefined})
  assert.deepEqual(wait('m333+','m123p456s456z1'),['z1'])
  assert.deepEqual(wait('m333+','m123m12p456z11'),[])
  assert.deepEqual(wait('m5550','m34p456s456z11'),['m2'])
  assert.deepEqual(wait('m3333','m45p456s456z11'),['m6'])
  // All other copies in rivers do not change the shape of the player's hand.
  assert.deepEqual(waits({...r.hands[0],tiles:tiles('m12p456s456z11'),draw:undefined,
    melds:['z7777'],river:Array(4).fill({tile:'m3'})}),['m3'])
})

test('連荘と場の移行、オーラス、持ち点が負の場合に終了',()=>{
  const m=newMatch('east')
  const r=m.round
  r.result={reason:'荒牌流局',delta:[0,0,0,0],tenpai:[0]}
  const another=finishRound(m)
  assert.equal(another.done,false)
  const again=nextRound(another,wall())
  assert.equal(again.round.honba,1)
  assert.equal(again.round.number,0)
  r.number=3
  r.dealer=3
  assert.equal(finishRound(m).done,true)
  const south=nextRound(finishRound({...m,format:'south'}),wall())
  assert.deepEqual([south.round.number,south.round.dealer],[4,0])
  r.points=[-100,50100,25000,25000]
  assert.ok(finishRound({...m,format:'south'}).done)
})

test('投了者を4位、残り首位へ供託。同点首位の記録と終了後の操作拒否',()=>{
  const m=newMatch('single')
  assert.equal(standing(m.round,1).outcome,'draw')
  m.round.points=[38000,23000,20000,18000]
  m.round.sticks=1
  const p=step(m,0,'resign')
  assert.ok(p.done)
  assert.deepEqual(p.round.points,[38000,24000,20000,18000])
  assert.deepEqual(p.round.result.delta,[0,1000,0,0])
  assert.equal(p.log.award,1)
  assert.equal(p.round.sticks,0)
  const played=step(newMatch('single',{...m.log.start,points:[38000,23000,20000,18000],sticks:1}),0,'resign')
  assert.deepEqual(replay(played.log,1),played.round)
  assert.equal(standing(p.round,0).rank,4)
  assert.equal(standing(p.round,1).outcome,'win')
  assert.throws(()=>step(p,0,'resign'))
})

test('実際の牌山で再現し、一局だけ分岐して元の対局を保持',()=>{
  let m=newMatch('east')
  for(let n=0;n<50;n++){
    const r=m.round
    if(r.result)break
    const seat=r.pending?seats.find(s=>r.pending.answers[s]===null):r.turn
    const item=option(r,seat,'pass')??option(r,seat,'discard')
    m=step(m,seat,item.key)
  }
  const saved=JSON.stringify(m)
  const log=JSON.parse(JSON.stringify(m.log))
  assert.equal(JSON.stringify(replay(log,log.steps.length)),JSON.stringify(m.round))
  const training=branch(log,3)
  assert.equal(training.format,'single')
  assert.equal(training.log.steps.length,3)
  assert.ok(step(training,3,'resign').done)
  assert.equal(JSON.stringify(m),saved)
  assert.throws(()=>replay(log,-1))
  assert.throws(()=>branch(log,999))
})
