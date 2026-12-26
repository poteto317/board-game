import assert from 'node:assert/strict'
import test from 'node:test'
import {games,play,initial,legal,Illegal} from '../lib/game.ts'
import {analyze} from '../lib/review/analyze.ts'
import {flagged} from '../lib/review/types.ts'
import {replayPositions} from '../lib/replay.ts'
import {localTurn,cpuTurn,practice,surrender,start} from '../lib/local.ts'
import {localResult} from '../lib/results.ts'
import {collect,eligible,positionOf} from '../lib/drill/questions.ts'
import {judge} from '../lib/drill/judge.ts'
import {example} from '../lib/drill/examples.ts'
import {clue} from '../lib/drill/clue.ts'

const cpu={level:'normal',human:0}
const pass={control:'pass',to:-1}
const moves={
  reversi:[19,18,17,9,1],chess:[[53,45],[12,28],[54,38],[3,39]],
  gomoku:[0,30,1,45,2,60,3,16,4],go:[1,0,33,30,9,71,pass,pass],
  shogi:[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],{drop:'g',to:13}]
}
const step=a=>typeof a==='number'?{to:a}:Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a
function make(table,actions){
  const t=actions.reduce((t,m)=>localTurn(t,step(m),cpuTurn(t)),table)
  return localResult(t.pos.outcome?t:surrender(t))
}
const record=kind=>make(start(kind,undefined,cpu),moves[kind])
for(const kind of games)test(kind+' finds only the player’s mistakes and replays immutable positions in every mode',()=>{
  const r=record(kind),before=structuredClone(r)
  const frames=replayPositions(r),report=[...analyze(r)]
  assert.ok(eligible(r))
  const shared={...r,mode:'shared',level:undefined}
  assert.deepEqual(collect(shared,report),[])
  const expected=report.filter(flagged)
  assert.ok(expected.length)
  for(const side of [0,1]){
    const mine=expected.filter(e=>e.side===side).map(e=>e.index).sort()
    const match={...r,side}
    for(const result of [match,{...match,mode:'online',level:undefined},{...match,mode:'practice'},shared]){
      const questions=collect(result,report,result.mode==='shared'?side:1-side)
      assert.deepEqual(questions.map(q=>q.item.index).sort(),mine)
      for(const q of questions){
        const p=positionOf(q)
        assert.deepEqual(p,frames[q.item.index-1])
        assert.equal(p.turn,side)
        const copy=structuredClone(p)
        assert.equal(judge(p,q.item,q.item.move).verdict,'repeat')
        assert.equal(judge(p,q.item,q.item.better).verdict,'correct')
        assert.throws(()=>judge(p,q.item,{to:999}),Illegal)
        assert.deepEqual(p,copy)
      }
    }
  }
  assert.deepEqual(r,before)
})

test('Practice records use the original ply, not an array offset or turn parity',()=>{
  const board=replayPositions(record('shogi'))[7]
  const r=make(practice(board,{...cpu,human:1}),moves.shogi.slice(7))
  const [q]=collect(r,[...analyze(r)])
  assert.equal(q.item.index,1)
  assert.equal(q.item.ply,8)
  assert.deepEqual(positionOf(q),board)
  assert.equal(positionOf(q).shogi.hands[0].g,1)
  assert.ok(q.key.includes(r.id))
})

test('No puzzles from unrecorded turns, skipped games or a result without its own turn',()=>{
  const r=record('chess')
  assert.equal(eligible({...r,line:undefined}),false)
  assert.equal(eligible(localResult(surrender(start('go',9,cpu)))),false)
  const early=make(start('chess',undefined,{...cpu,human:1}),[[52,36]])
  assert.deepEqual(collect(early,[...analyze(early)]),[])
  const [q]=collect(r,[...analyze(r)])
  assert.equal(positionOf({...q,record:{...r,line:{version:1,steps:[{to:1000}]}}}),null)
  assert.equal(positionOf({...q,item:{...q.item,side:1}}),null)
})

test('Both open ends of a four are correct, and a second legal defence to mate is accepted',()=>{
  const r=make(start('gomoku',undefined,cpu),[112,0,111,2,113,4,114,6,77])
  const q=collect(r,[...analyze(r)]).find(q=>q.item.ply===9)
  const p=positionOf(q)
  for(const to of [110,115])assert.ok(['correct','alternative'].includes(judge(p,q.item,{to}).verdict))
  const r2=record('chess')
  const [defend]=collect(r2,[...analyze(r2)])
  assert.equal(judge(positionOf(defend),defend.item,{from:54,to:46}).verdict,'alternative')
})

test('Pass, drops, promotions and explicit examples use the game rules',()=>{
  for(const kind of games){
    const demo=example(kind),p=positionOf(demo)
    assert.ok(p&&!demo.record&&!demo.key)
    assert.ok(flagged(demo.item))
    assert.doesNotMatch(clue(p,demo.item),/[A-Za-z][0-9]+|[1-9][一二三四五六七八九]/u)
    assert.equal(judge(p,demo.item,demo.item.better).verdict,'correct')
  }
  const go=make(start('go',19,cpu),[1,0,pass,pass])
  const q=collect(go,[...analyze(go)]).find(q=>q.item.ply===3)
  assert.equal(q.item.move.control,'pass')
  assert.equal(positionOf(q).go.n,19)
  assert.equal(judge(positionOf(q),q.item,pass).verdict,'repeat')
  const s=example('shogi')
  assert.equal(s.item.better.drop,'g')
  const holes=positionOf(s).shogi.hands[0].g
  judge(positionOf(s),s.item,s.item.better)
  assert.equal(positionOf(s).shogi.hands[0].g,holes)
})

test('Other equally open star points solve Go opening problems without marking edge plays correct',()=>{
  for(const n of [9,13,19]){
    const r=make(start('go',n,cpu),[0,1])
    const [q]=collect(r,[...analyze(r)])
    const p=positionOf(q)
    const distance=n===9?2:3
    const corners=[distance,n-1-distance]
    for(const y of corners)for(const x of corners){
      assert.ok(['correct','alternative'].includes(judge(p,q.item,{to:y*n+x}).verdict))
    }
    assert.equal(judge(p,q.item,{to:n-1}).verdict,'retry')
  }
})

test('An automatic pass in Reversi never reassigns the human seat',()=>{
  let pos=initial('reversi')
  const moves=[]
  while(!pos.outcome){
    const to=legal(pos)[0]
    moves.push(to)
    pos=play(pos,{to})
  }
  const r=make(start('reversi',undefined,cpu),moves)
  const frames=replayPositions(r),report=[...analyze(r)]
  assert.ok(frames.some(p=>p.passed!==undefined))
  for(const side of [0,1])for(const q of collect({...r,side},report)){
    assert.equal(frames[q.item.index-1].turn,side)
  }
})
