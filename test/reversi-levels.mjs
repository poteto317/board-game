import assert from 'node:assert/strict'
import test from 'node:test'
import {initial,legal,play} from '../lib/game.ts'
import {levels} from '../lib/cpu/level.ts'
import {isOpponent,strengthKey,strengthName} from '../lib/cpu/opponent.ts'
import {reversiOrder} from '../lib/cpu/reversiOrder.ts'
import {reversiAt,reversiRank} from '../lib/cpu/reversiLevels.ts'
import {decide} from '../lib/cpu/engine.ts'
import {duel,trialRandom} from '../scripts/reversi/match.mjs'
import {experiment} from '../scripts/reversi/experiment.mjs'
import {policyMove} from '../lib/cpu/reversiPolicy.ts'

const opponent=(n,human=0)=>({...reversiAt(n),human})

test('all 100 opponents round-trip, with the original settings unchanged after insertion',()=>{
  assert.equal(reversiOrder.length,100)
  assert.equal(new Set(reversiOrder).size,100)
  for(let n=1;n<=100;n++){
    const cpu=opponent(n,1)
    assert.equal(reversiRank(cpu),n)
    assert.equal(strengthKey(cpu),reversiOrder[n-1])
    assert.ok(isOpponent(cpu,'reversi'))
    assert.equal(strengthName('reversi',cpu),'Lv.'+n)
  }
  for(const n of [0,101,.5,NaN,Infinity,'20'])assert.throws(()=>reversiAt(n))
  for(const level of levels){
    assert.deepEqual(reversiAt(reversiRank({level})),{level})
    assert.ok(isOpponent({level,human:0},'chess'))
  }
  const before=['easy','normal','hard'],after=['easy',reversiOrder[1],'normal','hard']
  assert.equal(reversiRank({level:'normal'},before),2)
  assert.equal(reversiRank({level:'normal'},after),3)
  const saved=reversiAt(2,after)
  const swapped=['easy','normal',reversiOrder[1],'hard']
  assert.deepEqual(saved,reversiAt(3,swapped))
  assert.equal(reversiRank(saved,swapped),3)
})

test('the engine uses the measured policy and leaves the 3 legacy engines intact',()=>{
  let pos=initial('reversi')
  for(let i=0;i<9;i++)pos=play(pos,{to:legal(pos)[0]})
  for(const id of reversiOrder){
    const cpu=reversiAt(reversiOrder.indexOf(id)+1)
    const random=()=>.42
    const actual=decide(pos,cpu.level,{...cpu,random,time:0})
    assert.ok(legal(pos).includes(actual.move.to))
    if(cpu.reversiId)assert.deepEqual(actual,policyMove(pos,Number(id.slice(3)),random))
    else assert.deepEqual(actual,decide(pos,id,{random,time:0}))
  }
})

test('complete games played with the app engine reproduce both seats in the tournament',()=>{
  const custom=reversiOrder.map((_,index)=>reversiAt(index+1)).filter(c=>c.reversiId)
  for(const [a,b] of [[reversiAt(1),custom[9]],[custom[54],custom[84]],[custom[68],custom.at(-1)]]){
    const ids=[strengthKey(a),strengthKey(b)]
    const seed=experiment.seed+'/direct/'+ids.join('/')
    const actual=[0,1].map(seat=>{
      const tape=trialRandom(seed,0,seat)
      let pos=initial('reversi')
      while(!pos.outcome){
        const role=pos.turn===seat?0:1
        const cpu=role?b:a
        const random=tape.at(pos.ply,role)
        pos=play(pos,decide(pos,cpu.level,{...cpu,random}).move)
      }
      return pos.outcome.winner===null?1:pos.outcome.winner===seat?2:0
    })
    assert.deepEqual(actual,duel(...ids,seed,0,experiment.limits))
  }
})

test('worker identifies a ranked reply and keeps legacy replies backward-compatible',async()=>{
  const self=globalThis.self
  const replies=[]
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts')
    const pos=initial('reversi'),cpu=opponent(42)
    globalThis.self.onmessage({data:{pos,...cpu,coach:true}})
    globalThis.self.onmessage({data:{pos,level:'easy'}})
    assert.equal(replies[0].reversiId,cpu.reversiId)
    assert.ok(legal(pos).includes(replies[0].decision.move.to))
    assert.ok(legal(pos).includes(replies[1].to))
  }finally{
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
})
