import assert from 'node:assert/strict'
import test from 'node:test'
import {initial,legal,play} from '../lib/game.ts'
import {decide} from '../lib/cpu/engine.ts'
import {PolicyBoard,policyMove} from '../lib/cpu/reversiPolicy.ts'
import {budget} from '../lib/cpu/search.ts'
import {reversi,diskScores} from '../lib/cpu/reversi.ts'
import {duel,trialRandom} from '../scripts/reversi/match.mjs'
import {chance} from '../lib/cpu/reversiProfile.ts'

const clock={normal:6,hard:8}
const fixed=(...values)=>()=>values.shift()
const sorted=xs=>Array.from(xs).sort((a,b)=>a-b)

test('per-move strategy keeps the original easy choice and explains the actual move',()=>{
  const pos=initial('reversi')
  for(const draw of [.3,.7]){
    const old=decide(pos,'easy',{random:fixed(draw,.6)})
    assert.deepEqual(policyMove(pos,4000,fixed(draw,.6,.8)),old)
    assert.equal(policyMove(pos,4000,fixed(draw,.6,.1)).method,'onePly')
  }
  assert.deepEqual(pos,initial('reversi'))
})

test('tournament play matches every legal move, flip, forced pass and final result',()=>{
  let passes=0,early=0,forced=0
  for(let i=0;i<36;i++){
    let pos=initial('reversi')
    const board=new PolicyBoard(pos.cells)
    const tape=trialRandom('rules',i,0)
    for(;!pos.outcome;){
      const moves=legal(pos)
      assert.deepEqual(sorted(board.options(pos.turn)),moves)
      for(const turn of [0,1])assert.equal(board.canPlay(turn),board.options(turn).length>0)
      const p=[0,2400,6100,9700,16800][i%5]
      const actual=board.choose(pos.turn,p,tape.at(pos.ply))
      const expected=p?policyMove(pos,p,tape.at(pos.ply)):decide(pos,'easy',{random:tape.at(pos.ply)})
      assert.deepEqual(actual,expected)
      assert.equal(actual.method==='only',moves.length===1)
      if(moves.length===1)forced++
      board.put(pos.turn,actual.move.to)
      pos=play(pos,actual.move)
      if(pos.passed!==undefined)passes++
      assert.deepEqual(board.cells(),pos.cells)
    }
    assert.deepEqual(board.options(0),[])
    assert.deepEqual(board.options(1),[])
    assert.equal(board.winner(),pos.outcome.winner)
    if(pos.ply<60)early++
  }
  assert.ok(passes&&forced&&early,JSON.stringify({passes,forced,early}))
})

test('an advanced opponent sometimes uses the original two-ply evaluator, without a time race',()=>{
  const pos=initial('reversi')
  const tape=trialRandom('advanced',10,0)
  const draw=tape.at(2),prefix=[.3,.4,.2]
  const actual=policyMove(pos,16000,()=>prefix.shift()??draw())
  assert.deepEqual(actual,decide(pos,'normal',{random:tape.at(2),time:Infinity}))
  assert.equal(policyMove(pos,16000,()=>.8).method,'onePly')
})

test('the highest profiles mix two and three plies per move, and never alter the legacy search',()=>{
  assert.equal(chance('v1-30000'),30000)
  for(const bad of ['v1-0','v1-0001','v1-30001','v1-1.5','v1-1e4','v2-10000'])assert.throws(()=>chance(bad))
  const tape=trialRandom('three',33,0)
  let pos=initial('reversi')
  for(let ply=0;ply<19;ply++)pos=play(pos,decide(pos,'easy',{random:tape.at(ply)}).move)
  for(const ticket of [.3,.75]){
    const prefix=[.1,.85,ticket],draw=tape.at(19)
    const actual=policyMove(pos,25000,()=>prefix.shift()??draw())
    const search=budget(ticket<.5?'hard':'normal',{random:tape.at(19),time:Infinity})
    const expected=reversi(pos,search,ticket<.5?3:undefined)
    assert.equal(search.completed,ticket<.5?3:2)
    assert.deepEqual(actual,expected)
  }
})

test('a strategic late move maximizes the final disc margin, including a possible pass',()=>{
  for(let i=0;i<12;i++){
    let pos=initial('reversi')
    const tape=trialRandom('finish',i,1)
    while(!pos.outcome&&pos.ply<54)pos=play(pos,decide(pos,'easy',{random:tape.at(pos.ply)}).move)
    if(pos.outcome||legal(pos).length<2)continue
    const {scores}=diskScores(pos)
    const choice=policyMove(pos,10000,tape.at(54))
    assert.equal(choice.method,'endgame')
    assert.equal(scores.find(m=>m.to===choice.move.to).value,scores[0].value)
  }
})

test('randomness is paired by ply and colour, with disjoint trial streams even on a long search',()=>{
  const sample=(trial,side,ply)=>Array.from({length:1024},trialRandom('verify',trial,side).at(ply))
  const x=sample(7,0,0)
  assert.deepEqual(x,sample(7,0,0))
  for(const y of [sample(8,0,0),sample(7,1,0),sample(7,0,1)]){
    const keys=new Set(x.slice(1).map((v,i)=>x[i]+','+v))
    assert.ok(y.slice(1).every((v,i)=>!keys.has(y[i]+','+v)))
  }
  assert.notEqual(trialRandom('pilot',7,0).at(0)(),x[0])
})

test('legacy easy delegates every move to the game engine from the first draw in both seats',()=>{
  const seed='easy-legacy',actual=[],expected=[]
  const games=duel('easy','easy',seed,5,clock,(step,decision)=>actual.push([step.ply,decision]))
  const reference=[0,1].map(seat=>{
    let pos=initial('reversi')
    const tape=trialRandom(seed,5,seat)
    while(!pos.outcome){
      const random=tape.at(pos.ply,pos.turn===seat?0:1)
      const decision=decide(pos,'easy',{random})
      expected.push([pos.ply,decision])
      pos=play(pos,decision.move)
    }
    return pos.outcome.winner===null?1:pos.outcome.winner===seat?2:0
  })
  assert.equal(actual.length,expected.length)
  assert.deepEqual(actual,expected)
  assert.deepEqual(games,reference)
})

test('outcomes reproduce for both colours including clocked reference opponents',()=>{
  for(const player of ['easy','normal','hard','v1-5400']){
    const run=()=>duel(player,'v1-6100','repeat',3,clock)
    const games=run()
    assert.deepEqual(games,run())
    assert.equal(games.length,2)
    assert.ok(games.every(s=>[0,1,2].includes(s)))
  }
})
