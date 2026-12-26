import assert from 'node:assert/strict'
import {play,legal,Illegal,games} from '../lib/game.ts'
import test from 'node:test'
import {start,localTurn,surrender,practice,cpuTurn} from '../lib/local.ts'
import {localResult,validResult} from '../lib/results.ts'
import {replayPositions} from '../lib/replay.ts'
import {parsePending} from '../lib/resultStore.ts'
import {analyze} from '../lib/review/analyze.ts'
import {moveText} from '../lib/notation.ts'
import {flagged} from '../lib/review/types.ts'

const cpu={human:0,level:'normal'}
const move=m=>typeof m==='number'?{to:m}:Array.isArray(m)?{from:m[0],to:m[1],promotion:m[2]}:m
const apply=(t,m)=>localTurn(t,move(m),cpuTurn(t))
const playAll=(t,moves)=>moves.reduce(apply,t)
const pass={to:-1,control:'pass'},accept={to:-1,control:'accept'},resume={to:-1,control:'resume'}
const shogi=[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],{drop:'g',to:13}]
const moves={
  reversi:[19,18,17,9],
  chess:[[53,45],[12,28],[54,38],[3,39]],
  gomoku:[112,127,111,126,113,128,114,129,110],
  go:[1,0,9,79,10,71,pass,pass],
  shogi
}
function record(t){
  const r=localResult(t.pos.outcome?t:surrender(t))
  assert.ok(validResult(r))
  return parsePending(JSON.stringify(r))
}

for(const kind of games)test(kind+' checks both seats, every move, and only legal independent alternatives',()=>{
  const r=record(playAll(start(kind,undefined,cpu),moves[kind]))
  const copy=structuredClone(r),frames=replayPositions(r),report=[...analyze(r)]
  assert.equal(report.length,r.ply)
  assert.ok(report.some(flagged))
  assert.deepEqual(report,[...analyze({...r,side:1,mode:'online',level:undefined})])
  assert.deepEqual(report,[...analyze({...r,mode:'cpu',level:'easy'})])
  assert.deepEqual(r,copy)
  for(const [i,e] of report.entries()){
    const p=frames[i],next=play(p,e.move)
    assert.equal(e.index,i+1)
    assert.equal(e.ply,p.ply+1)
    assert.equal(e.side,p.turn)
    assert.ok(e.title&&e.reason&&e.tip)
    assert.doesNotMatch(JSON.stringify(e),/undefined|NaN/)
    if(flagged(e)){
      assert.ok(e.better)
      assert.notEqual(moveText(p,e.better),moveText(p,e.move))
    }
    if(e.better)assert.notDeepEqual(play(p,e.better),next)
    if(e.reply)assert.doesNotThrow(()=>play(next,e.reply))
    if(next.outcome?.winner===p.turn)assert.ok(!flagged(e))
  }
  const fork=record(playAll(practice(frames[2],cpu),moves[kind].slice(2)))
  assert.deepEqual([...analyze(fork)],report.slice(2).map(e=>({...e,index:e.index-2})))
})

test('chess detects both a mate in one and allowing it, with a real escape',()=>{
  const r=record(playAll(start('chess'),[...moves.chess.slice(0,3),[1,18]]))
  const frames=replayPositions(r)
  const [bad,miss]=[...analyze(r)].slice(2)
  assert.equal(bad.grade,'blunder')
  assert.match(bad.tip,/g2 → g3/)
  assert.deepEqual(bad.reply,{from:3,to:39})
  assert.equal(play(frames[3],bad.reply).outcome.reason,'チェックメイト')
  const safer=play(frames[2],bad.better)
  assert.equal(play(safer,bad.reply).outcome,undefined)
  assert.equal(miss.grade,'blunder')
  assert.deepEqual(miss.better,bad.reply)
  assert.equal(play(frames[3],miss.better).outcome.winner,1)
})

test('shogi finds a mating gold drop and a defence without consuming either hand',()=>{
  const r=record(playAll(start('shogi'),[...shogi.slice(0,8),[5,6]]))
  const frames=replayPositions(r)
  const [bad,miss]=[...analyze(r)].slice(7)
  assert.deepEqual(bad.reply,{drop:'g',to:13})
  assert.equal(bad.grade,'blunder')
  assert.deepEqual(miss.better,bad.reply)
  assert.equal(play(frames[8],miss.better).outcome.reason,'詰み')
  assert.equal(frames[8].shogi.hands[0].g,1)
  const safer=play(frames[7],bad.better)
  assert.equal(play(safer,bad.reply).outcome,undefined)
})

test('gomoku finds the only block and a missed win, with no blame after an unavoidable fork',()=>{
  const r=record(playAll(start('gomoku'),[0,30,1,45,2,60,3,16,17]))
  const frames=replayPositions(r)
  const [bad,miss]=[...analyze(r)].slice(7)
  assert.equal(bad.better.to,4)
  assert.equal(bad.reply.to,4)
  assert.equal(play(frames[8],bad.reply).outcome.winner,0)
  assert.equal(miss.better.to,4)
  const fork=record(playAll(start('gomoku'),moves.gomoku))
  const advice=[...analyze(fork)]
  assert.ok(flagged(advice[5]))
  assert.equal(advice[6].grade,'good')
  assert.equal(advice[7].grade,'normal')
  assert.ok(!advice[7].better)
})

test('reversi explains corner replies and proves a six-empty swing with exact play',()=>{
  let t=start('reversi')
  for(let i=0;!t.pos.outcome;i++){
    const options=legal(t.pos)
    t=apply(t,options[(i*7)%options.length])
  }
  const r=record(t),frames=replayPositions(r),notes=[...analyze(r)]
  const issue=notes.find(e=>e.reply&&[0,7,56,63].includes(e.reply.to))
  assert.match(issue.title,/角/)
  assert.ok(!legal(play(frames[issue.index-1],issue.better)).includes(issue.reply.to))
  const exact=notes[54]
  assert.equal(exact.grade,'blunder')
  assert.equal(exact.better.to,42)
  function last(pos,us){
    if(pos.outcome)return pos.cells.filter(c=>c===(us?'w':'b')).length-pos.cells.filter(c=>c===(us?'b':'w')).length
    const choices=legal(pos).map(to=>last(play(pos,{to}),us))
    return pos.turn===us?Math.max(...choices):Math.min(...choices)
  }
  const p=frames[54]
  assert.equal(last(frames[55],p.turn),-6)
  assert.equal(last(play(p,exact.better),p.turn),18)
  assert.match(exact.tip,/18石差/)
  assert.ok(!flagged(notes.at(-1)))
})

test('go shows saves, captures, and passes on every size, exact ko and post-pass state',()=>{
  for(const n of [9,13,19]){
    const t=playAll(start('go',n),[1,0,n*3+3,n*3+5,pass,pass,{to:0,control:'mark'},resume,n,pass,pass,accept,accept])
    const r=record(t),notes=[...analyze(r)]
    assert.equal(notes.length,9)
    assert.equal(notes[2].better.to,n)
    assert.equal(notes[3].better.to,n)
    assert.equal(notes[3].reply.to,n)
    assert.match(notes[2].title,/取る/)
    assert.match(notes[3].title,/守る/)
    assert.equal(notes[5].move.control,'pass')
    assert.equal(notes[6].ply,7)
    assert.equal(notes.at(-1).grade,'normal')
  }
  const t=playAll(start('go'),[1,10,9,2,19,12,80,20,11,48])
  const advice=[...analyze(record(t))]
  assert.throws(()=>play(t.history.at(-1),{to:10}),Illegal)
  assert.notEqual(advice[8].reply?.to,10)
  assert.notEqual(advice[9].better?.to,10)
})

test('no moves or legacy and damaged histories never invent advice',()=>{
  const empty=record(start('chess'))
  assert.deepEqual([...analyze(empty)],[])
  assert.throws(()=>[...analyze({...empty,line:undefined})])
  const r=record(playAll(start('chess'),moves.chess))
  r.line.steps[1]={to:90}
  assert.throws(()=>[...analyze(r)])
})

test('chess distinguishes a hanging queen from an even pawn trade',()=>{
  const loose=record(playAll(start('chess'),[[52,36],[12,28],[59,31],[14,22],[57,42]]))
  const blunder=[...analyze(loose)].at(-1)
  assert.equal(blunder.grade,'blunder')
  assert.match(blunder.title,/クイーン/)
  assert.deepEqual(blunder.reply,{from:22,to:31})
  assert.equal(blunder.better.from,31)
  const trade=record(playAll(start('chess'),[[52,36],[11,27],[36,27],[3,27],[57,42]]))
  assert.equal(flagged([...analyze(trade)][2]),false)
})

test('gomoku blocks a broken four even when the hole is in the middle',()=>{
  const r=record(playAll(start('gomoku'),[0,30,1,45,3,68,4,16,2]))
  const e=[...analyze(r)][7]
  assert.equal(e.better.to,2)
  assert.equal(e.reply.to,2)
})

test('go pass can miss a capture, and both consecutive passes are counted',()=>{
  const r=record(playAll(start('go'),[1,0,pass,pass,accept,accept]))
  const notes=[...analyze(r)]
  assert.equal(notes.length,4)
  assert.equal(notes[2].move.control,'pass')
  assert.equal(notes[2].better.to,9)
  assert.equal(notes[3].move.control,'pass')
  assert.equal(flagged(notes[3]),false)
})

test('automatic reversi passes preserve the same mover for the very next analysis',()=>{
  let t=start('reversi')
  while(!t.pos.outcome)t=apply(t,legal(t.pos)[0])
  const frames=replayPositions(record(t)),report=[...analyze(record(t))]
  const i=frames.findIndex(p=>p.passed!==undefined)
  assert.ok(i>0)
  assert.equal(report[i].side,report[i-1].side)
  assert.equal(report.length,t.pos.ply)
})
