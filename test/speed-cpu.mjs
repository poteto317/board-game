import test from 'node:test'
import assert from 'node:assert/strict'
import {levels} from '../lib/cpu/level.ts'
import {deal,place,advance,left,visible} from '../lib/speed/match.ts'
import {think,delay} from '../lib/speed/cpu.ts'
import {start,tick,put} from '../app/speed/local.ts'
import {play,position} from './speed-fixture.mjs'

test('速いほど次の手を残す。将来の札は全レベルで参照しない',()=>{
  for(let n=0;n<100;n++){
    assert.ok(delay('hard')<delay('normal'))
    assert.ok(delay('normal')<delay('easy'))
  }
  // 3 ← 4 ← 5 opens a second play, whereas 3 ← 2 is a dead end.
  const b=visible(position([49,5,9],[24]))
  assert.deepEqual(think(b,0,'hard'),play(b,0,1,0))
  for(const level of levels){
    const publicOnly=new Proxy(b,{get(target,key){
      assert.ok(!['packs','reserved'].includes(key))
      return target[key]
    }})
    assert.ok(think(publicOnly,0,level))
    assert.equal(think({...b,winner:1},0,level),null)
  }
})

test('対面は3秒間を待ち、両方の操作を受け付け、放置では自動で出さない',()=>{
  const g=start('duo')
  g.match=position([5,9],[24,20])
  const p=play(g.match,0,0,0)
  tick(g,2999)
  assert.ok(put(g,0,p))
  tick(g,1)
  assert.equal(put(g,0,p),null)
  tick(g,20000)
  assert.deepEqual(g.match.piles,[5,28])
  assert.equal(put(g,1,play(g.match,1,0,1)),null)
  assert.deepEqual(g.match.piles,[5,24])
})

test('人が立て続けに置いてもCPUの次の操作を先延ばしにしない',()=>{
  const g=start('normal')
  g.match=position([5,9,13,17],[24,20])
  tick(g,3000)
  assert.ok(put(g,1,play(g.match,1,0,1)))
  const when=g.due
  for(let i=0;i<3;i++){
    tick(g,200)
    assert.equal(put(g,0,play(g.match,0,i,0)),null)
    assert.equal(g.due,when)
  }
  tick(g,when-g.now)
  assert.equal(g.match.piles[1],24)
  const before=structuredClone(g)
  tick(g,0)
  assert.deepEqual(g,before)
})

test('CPU同士でも全レベルが山切れの予約まで進めて完走する',()=>{
  for(let i=0;i<1200;i++){
    const m=deal(0),seen=new Set(m.piles)
    for(let n=1;n<=100&&m.winner===null;n++){
      const now=n*2000,past=m.piles.slice()
      if(m.flipAt!==null)assert.equal(advance(m,now),true)
      else{
        const b=visible(m),a=n%2
        const seat=think(b,a,'normal')?a:1-a
        const p=think(b,seat,levels[(i+seat)%3])
        assert.ok(p)
        assert.equal(place(m,seat,p,now),null)
      }
      for(const card of m.piles)if(!past.includes(card)){
        assert.ok(!seen.has(card))
        seen.add(card)
      }
      assert.equal(seen.size+left(m,0)+left(m,1),52)
    }
    assert.notEqual(m.winner,null)
    assert.equal(Math.min(left(m,0),left(m,1)),0)
  }
})
