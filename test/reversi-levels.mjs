import assert from 'node:assert/strict'
import test from 'node:test'
import {initial,legal,play} from '../lib/game.ts'
import {start,startCoach,practice,restart,localTurn,takeBack,surrender} from '../lib/local.ts'
import {lastOpponent,rememberOpponent} from '../lib/player/localGames.ts'
import {validEntry} from '../lib/player/records.ts'
import {packGame,unpackGame} from '../lib/player/suspended.ts'
import {byLevel,localResult,validResult} from '../lib/results.ts'
import {levels} from '../lib/cpu/level.ts'
import {isOpponent,strengthKey,strengthName} from '../lib/cpu/opponent.ts'
import {reversiOrder} from '../lib/cpu/reversiOrder.ts'
import {historyProfiles,reversiAt,reversiRank} from '../lib/cpu/reversiLevels.ts'
import {decide} from '../lib/cpu/engine.ts'
import {duel,trialRandom} from '../scripts/reversi/match.mjs'
import {pilotPlan as experiment} from '../scripts/reversi/pilot.mjs'
import {masterMove} from '../lib/cpu/reversiExpert.ts'
import {policyMove} from '../lib/cpu/reversiPolicy.ts'

const opponent=(n,human=0)=>({...reversiAt(n),human})
const valid=(key,data)=>validEntry({key,value:JSON.stringify(data),revision:0})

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

test('unknown, inconsistent and cross-game profiles cannot enter settings, saves, records or play',()=>{
  const cpu=opponent(42)
  const game=start('reversi',undefined,cpu)
  const result=localResult(surrender(game))
  const data=JSON.parse(packGame(game))
  const key='banbiyori-cpu-v1-reversi'
  assert.ok(valid(key,data))
  for(const invalid of [{reversiId:'v1-999999'},{reversiId:42},{reversiId:null},{reversiId:'easy'},
    {level:levels.find(l=>l!==cpu.level)}]){
    const bad={...cpu,...invalid}
    assert.ok(!isOpponent(bad,'reversi'))
    assert.ok(!valid('banbiyori-settings-v1-reversi',bad))
    assert.ok(!valid(key,{...data,cpu:bad}))
    assert.ok(!validResult({...result,...invalid}))
    assert.throws(()=>decide(game.pos,bad.level,bad))
  }
  assert.ok(!valid('banbiyori-settings-v1-chess',cpu))
  assert.ok(!validResult({...result,kind:'chess'}))
  assert.ok(!validResult({...result,mode:'shared',level:undefined}))
  assert.ok(!valid('banbiyori-cpu-v1-chess',{...data,kind:'chess'}))
  assert.throws(()=>decide(initial('gomoku'),cpu.level,cpu))
})

test('preferences, undo, rematch, both practice types and results preserve exact strategy identity',()=>{
  const storage=new Map()
  const prev=globalThis.localStorage
  try{
    globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,v)=>storage.set(key,v)}
    assert.deepEqual(lastOpponent('reversi'),{level:'normal',human:0})
    const cpu=opponent(42)
    rememberOpponent('reversi',cpu)
    assert.deepEqual(lastOpponent('reversi'),cpu)
    assert.ok(valid('banbiyori-settings-v1-reversi',cpu))
    assert.deepEqual(lastOpponent('chess'),{level:'normal',human:0})
    for(const [key,t] of [
      ['cpu',start('reversi',undefined,cpu)],
      ['coach',startCoach('reversi',undefined,cpu)],
      ['practice',practice(initial('reversi'),cpu)]
    ]){
      const moved=localTurn(t,{to:legal(t.pos)[0]})
      const restored=unpackGame('banbiyori-'+key+'-v1-reversi',packGame(moved))
      assert.deepEqual(restored.cpu,cpu)
      assert.deepEqual(restart(restored).cpu,cpu)
      assert.deepEqual(takeBack(restored).cpu,cpu)
      const row=localResult(surrender(restored))
      assert.ok(validResult(row))
      assert.equal(row.reversiId,cpu.reversiId)
      assert.ok(valid('banbiyori-result-v1-'+row.id,row))
      const rows=[row,{...row,reversiId:undefined},{...row,reversiId:opponent(43).reversiId}]
      assert.equal(byLevel(rows,strengthKey(cpu),row.mode).played,1)
      assert.equal(byLevel(rows,cpu.level,row.mode).played,1)
    }
  }finally{
    if(prev===undefined)delete globalThis.localStorage
    else globalThis.localStorage=prev
  }
})

test('replacing a ranked profile keeps its saved CPU, sync, history, rematch and move intact',()=>{
  const cpu=opponent(42)
  const moved=localTurn(start('reversi',undefined,cpu),{to:legal(initial('reversi'))[0]})
  const key='banbiyori-cpu-v1-reversi',raw=packGame(moved)
  const row=localResult(surrender(moved))
  const decideAgain=t=>decide(t.pos,t.cpu.level,{...t.cpu,random:()=>.3})
  const before=decideAgain(moved)
  const replacement='v1-6001'
  const prev=globalThis.localStorage
  try{
    const storage=new Map()
    globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,v)=>storage.set(key,v)}
    rememberOpponent('reversi',cpu)
    reversiOrder[41]=replacement
    assert.ok(valid(key,JSON.parse(raw)))
    assert.ok(valid('banbiyori-settings-v1-reversi',cpu))
    assert.deepEqual(lastOpponent('reversi'),cpu)
    assert.ok(valid('banbiyori-result-v1-'+row.id,row))
    assert.ok(validResult(row))
    assert.equal(byLevel([row],cpu.reversiId).played,1)
    assert.equal(reversiRank(cpu),null)
    assert.deepEqual(historyProfiles(new Set([cpu.reversiId,'easy'])).map(strengthKey),['easy',cpu.reversiId])
    assert.match(strengthName('reversi',row),/^旧CPU #\d+$/)
    const saved=unpackGame(key,raw)
    assert.deepEqual(saved.cpu,cpu)
    assert.deepEqual(restart(saved).cpu,cpu)
    assert.deepEqual(decideAgain(saved),before)
    assert.ok(!validResult({...row,reversiId:replacement}),'an unreleased ID cannot become valid by editing the order')
  }finally{
    reversiOrder[41]=cpu.reversiId
    if(prev===undefined)delete globalThis.localStorage
    else globalThis.localStorage=prev
  }
})

test('the engine uses the measured policy and leaves the 3 legacy engines intact',()=>{
  let pos=initial('reversi')
  for(let i=0;i<9;i++)pos=play(pos,{to:legal(pos)[0]})
  for(const id of reversiOrder){
    const cpu=reversiAt(reversiOrder.indexOf(id)+1)
    const random=()=>.42
    const actual=decide(pos,cpu.level,{...cpu,random,time:0})
    assert.ok(legal(pos).includes(actual.move.to))
    if(id.startsWith('v2-'))assert.deepEqual(actual,masterMove(pos,Number(id.slice(3)),random))
    else if(cpu.reversiId)assert.deepEqual(actual,policyMove(pos,Number(id.slice(3)),random))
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

test('unreleased master IDs have no access to game or save slots',()=>{
  const cpu={level:'hard',reversiId:'v2-19',human:1}
  assert.ok(!isOpponent(cpu,'reversi'))
  assert.throws(()=>decide(initial('reversi'),cpu.level,cpu))
  assert.ok(!valid('banbiyori-settings-v1-reversi',cpu))
})

test('released anchors are 1, 35 and 70 with 30 additional measured opponents and the strongest search at 100',()=>{
  assert.deepEqual(levels.map(level=>reversiRank({level})),[1,35,70])
  assert.deepEqual([1,35,70].map(n=>reversiAt(n)),levels.map(level=>({level})))
  assert.equal(reversiOrder.slice(35,69).length,34)
  assert.equal(reversiOrder.slice(70).length,30)
  assert.equal(reversiAt(100).reversiId,'v2-20480')
  for(const n of [36,42,69,71,86,100]){
    const cpu=opponent(n)
    assert.equal(cpu.level,'hard')
    assert.ok(cpu.reversiId.startsWith('v2-'))
    assert.equal(reversiRank(cpu),n)
    assert.ok(!isOpponent({...cpu,level:'normal'},'reversi'))
    assert.ok(!isOpponent(cpu,'shogi'))
  }
})

test('all previously published IDs retain their precise opponent even when no longer ranked',async()=>{
  const {readFileSync}=await import('node:fs')
  const {profileStrength}=await import('../lib/cpu/reversiProfile.ts')
  const before=JSON.parse(readFileSync(new URL('../scripts/reversi/legacy/evidence.json',import.meta.url))).plan.order
  const retired=before.filter(id=>!reversiOrder.includes(id))
  assert.ok(retired.length>0)
  const played=historyProfiles(new Set(before)).map(strengthKey)
  assert.equal(played.length,100)
  for(const [i,id] of before.entries()){
    const cpu={...profileStrength(id),human:0}
    const saved=start('reversi',undefined,cpu)
    const restored=unpackGame('banbiyori-cpu-v1-reversi',packGame(saved))
    assert.deepEqual(restored.cpu,cpu)
    assert.deepEqual(restart(restored).cpu,cpu)
    assert.ok(validResult(localResult(surrender(saved))))
    assert.ok(played.includes(id))
    if(!retired.includes(id))continue
    assert.equal(strengthName('reversi',cpu),'旧CPU #'+(i+1))
    const random=()=>.27
    assert.deepEqual(decide(saved.pos,cpu.level,{...cpu,random}),policyMove(saved.pos,Number(id.slice(3)),random))
  }
})
