import test from 'node:test'
import assert from 'node:assert/strict'
import {actors,choices} from '../lib/mahjong/actions.ts'
import {deal,firstStart,seats} from '../lib/mahjong/model.ts'
import {tiles,normal,wall} from '../lib/mahjong/tiles.ts'
import {apply} from '../lib/mahjong/round.ts'
import {newMatch,nextRound,step} from '../lib/mahjong/match.ts'
import {replay} from '../lib/mahjong/record.ts'
import {view} from '../lib/mahjong/view.ts'
import {advise,assess,visibleCounts} from '../lib/mahjong/advice.ts'
import {decide} from '../lib/mahjong/cpu.ts'
import {explain} from '../lib/mahjong/explain.ts'

function table(text='m12345p45677s789',draw='z6'){
  const r=deal(firstStart())
  r.hands[0].tiles=tiles(text)
  r.hands[0].draw=draw
  r.hands[0].river=[{tile:'z3'}]
  r.wall[130]='z4'
  return r
}

test('手を進める候補で、暗槓と同じ5枚目の牌を待つ形をテンパイ扱いしない',()=>{
  const r=table('m12p456s456z11','z7')
  r.hands[0].melds=['m3333']
  r.kans=1
  assert.ok(assess(view(r,0)).find(c=>c.option.tile==='z7').distance>0)
})

test('見えない山と相手の手を変えても画面・ヒント・CPUの比較が変わらない',()=>{
  const r=table()
  const a=view(r,0)
  r.hands[1].tiles=tiles('m147p147s147z1234')
  r.wall[60]='s2'
  r.wall[131]='m4'
  const b=view(r,0)
  assert.deepEqual(a,b)
  assert.ok(!('wall' in a)&&!('cursor' in a))
  assert.equal(a.hands[1].count,13)
  assert.ok(!('draw' in a.hands[1])&&!('tiles' in a.hands[1]))
  assert.deepEqual(advise(a),advise(b))
  assert.deepEqual(decide(a,'hard'),decide(b,'hard'))
  assert.ok(!Object.hasOwn(view(r,1).hands[0],'tiles'))
})

test('リーチ・待ちの受け入れは情報が見える範囲だけで計算し、鳴かれた牌を重複しない',()=>{
  const r=table()
  r.hands[1].river=[{tile:'m6',called:true}]
  r.hands[2].melds=['m456-']
  const v=view(r,0),a=advise(v)
  assert.equal(visibleCounts(v).get('m6'),1)
  assert.equal(a.option.key,'riichi:z6_')
  assert.ok(a.reason.includes('リーチ'))
  const best=assess(v).find(x=>x.option.tile==='z6')
  assert.equal(best.distance,0)
  assert.deepEqual(best.improving,['m3','m6'])
  assert.equal(best.count,6)
  assert.ok(!assess(v).some(x=>x.count<0))
})

test('リーチ相手への現物と待ちの広さを比較。やさしい抽選を比較の結果と説明しない',()=>{
  const r=table('m147p147s147z1234','z7')
  r.hands[1].river=[{tile:'p4',riichi:true}]
  r.hands[1].riichi=1
  const a=decide(view(r,0),'hard')
  assert.equal(a.method,'safe')
  assert.equal(a.option.tile,'p4')
  const b=decide(view(r,0),'easy',()=>0)
  assert.equal(b.method,'random')
  const before=view(r,2)
  const after=view(apply(r,0,b.option.key),2)
  const text=explain(before,after,0,b).reason
  assert.match(text,/抽選|ランダム/)
  assert.doesNotMatch(text,/最善|待ち|受け入れ/)
})

test('和了優先・役牌ポン・見送り・強制ツモ切りを別の理由で選ぶ',()=>{
  const r=table('m12345p45677s789','m6')
  for(const level of ['easy','normal','hard'])assert.equal(decide(view(r,0),level).option.type,'tsumo')
  r.hands[0].riichi=1
  r.hands[0].draw='z5'
  assert.equal(decide(view(r,0),'hard').method,'forced')
  r.hands[1].tiles=tiles('m147p147s147z1255')
  // Do not let the random deal accidentally give another seat two
  // more whites after we placed three of them in the fixture.
  r.hands[2].tiles=tiles('m268p268s268z3467')
  r.hands[3].tiles=tiles('m159p159s159z1234')
  const p=apply(r,0,'discard:z5_')
  assert.equal(decide(view(p,1),'normal').option.type,'pon')
  assert.deepEqual(view(p,2).options,[])
  assert.ok(!JSON.stringify(view(p,2)).includes('pon:'))
  const ch=table('m147p147s147z1234','s7')
  ch.hands[1].tiles=tiles('m147p147s569z1234')
  assert.equal(decide(view(apply(ch,0,'discard:s7_'),1),'normal').option.type,'pass')
})

test('3段階の自動対局で牌の総数・合法手・点数・牌譜再現を確認',()=>{
  let seed=941432, wins=0
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const pile=()=>{
    const p=wall().sort()
    for(let i=135;i>0;i--){
      const j=Math.floor(random()*(i+1))
      const t=p[j];p[j]=p[i];p[i]=t
    }
    return p
  }
  for(const format of ['single','east','south']){
    let m=newMatch(format,firstStart(pile()))
    let steps=0
    while(!m.done){
      const r=m.round
      if(r.result){
        if(r.result.win)wins++
        m=nextRound(m,pile())
        continue
      }
      const seat=actors(r)[0]
      const v=view(r,seat)
      const d=decide(v,['easy','normal','hard'][seat%3],random)
      assert.ok(choices(r,seat).some(o=>o.key===d.option.key))
      const physical=r.hands.flatMap(h=>[...h.tiles,...(h.draw?[h.draw]:[]),...h.melds.flatMap(tiles),...h.river.filter(d=>!d.called).map(d=>d.tile)])
      const all=physical.concat(r.wall.slice(r.cursor,136-r.kans))
      assert.deepEqual(all.sort(),r.wall.slice().sort())
      assert.ok(all.every(t=>normal(t).length===2))
      m=step(m,seat,d.option.key)
      assert.equal(m.round.points.reduce((a,x)=>a+x)+m.round.sticks*1000,100000)
      assert.ok(++steps<32*300)
    }
    if(m.round.result.win)wins++
    assert.equal(JSON.stringify(replay(m.log,m.log.steps.length)),JSON.stringify(m.round))
    assert.equal(seats.length,4)
  }
  assert.ok(wins>0)
})
