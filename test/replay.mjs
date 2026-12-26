import assert from 'node:assert/strict'
import test from 'node:test'
import {initial,play,legal,other,Illegal,games} from '../lib/game.ts'
import {choose} from '../lib/cpu/engine.ts'
import {levels} from '../lib/cpu/level.ts'
import {start,localTurn,takeBack,surrender,practice,restart,cpuTurn} from '../lib/local.ts'
import {byLevel,localResult,validResult} from '../lib/results.ts'
import {replayPositions,canPractice,hasLine} from '../lib/replay.ts'
import {parsePending} from '../lib/resultStore.ts'

const clone=v=>JSON.parse(JSON.stringify(v))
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
for(const kind of games)test(kind+' replays every ply, both human and CPU can continue without changing the original',()=>{
  for(const opponent of [undefined,cpu,{human:1,level:'hard'}]){
    let t=start(kind,undefined,opponent)
    const expected=[t.pos]
    for(const a of moves[kind]){t=apply(t,a);expected.push(t.pos)}
    const r=record(t),snapshot=JSON.stringify(r)
    const frames=replayPositions(r)
    assert.deepEqual(clone(frames),clone(expected))
    const pos=frames[2]
    for(const level of levels)for(const human of [0,1]){
      const trial=practice(pos,{human,level})
      assert.equal(cpuTurn(trial),pos.turn!==human)
      assert.notEqual(trial.id,r.id)
      assert.equal(takeBack(trial),trial)
      const next=apply(trial,choose(pos,level,{time:0,random:()=>.4}))
      assert.equal(next.pos.ply,3)
      if(pos.turn===human)assert.deepEqual(takeBack(next),trial)
      const retry=restart(next)
      assert.notEqual(retry.id,trial.id)
      assert.deepEqual(retry.pos,pos)
      const result=record(next)
      assert.equal(result.mode,'practice')
      assert.equal(byLevel([result],level).played,0)
      assert.equal(byLevel([result],level,'practice').played,1)
      assert.deepEqual(clone(replayPositions(result)),clone([pos,next.pos]))
      assert.equal(JSON.stringify(r),snapshot)
    }
    if(t.pos.outcome||t.pos.go?.review){
      assert.equal(canPractice(frames.at(-1)),false)
      assert.throws(()=>practice(frames.at(-1),cpu),Illegal)
    }
  }
})

test('undo removes unused variations even after reload or a CPU response',()=>{
  for(const kind of games){
    const t=playAll(start(kind,undefined,cpu),moves[kind].slice(0,2))
    const back=takeBack(clone(t))
    assert.deepEqual(back.line.steps,[])
    const changed=apply(back,choose(back.pos,'easy',{time:0}))
    assert.deepEqual(clone(replayPositions(record(changed))),clone([back.pos,changed.pos]))
  }
})
test('Reversi auto-passes do not change the number of moves or force a side swap',()=>{
  let t=start('reversi',undefined,cpu),passAt=-1
  while(!t.pos.outcome){
    t=apply(t,legal(t.pos)[0])
    if(t.pos.passed!==undefined)passAt=t.pos.ply
  }
  const frames=replayPositions(record(t))
  assert.ok(passAt>0)
  assert.equal(frames[passAt].turn,frames[passAt-1].turn)
  assert.deepEqual(frames.at(-1).outcome,t.pos.outcome)
  assert.equal(frames.length,t.pos.ply+1)
})
test('shogi keeps drops, promotions and the full repetition history',()=>{
  const r=record(playAll(start('shogi'),shogi))
  assert.equal(r.line.steps[2].promotion,'+')
  assert.equal(r.line.steps.at(-1).drop,'g')
  const frames=replayPositions(r)
  assert.equal(frames[8].shogi.hands[0].g,1)
  const next=apply(practice(frames[8],cpu),shogi[8])
  assert.deepEqual(next.pos,frames[9])
  assert.equal(next.pos.outcome.reason,'詰み')
})
test('chess retains the en passant target, castling and threefold repetition across a fork',()=>{
  const chess=steps=>replayPositions(record(playAll(start('chess'),steps)))
  const ep=chess([[52,36],[8,16],[36,28],[11,27],[28,19]])
  assert.equal(ep[4].cells[27],'bp')
  assert.equal(ep[5].cells[27],'')
  assert.deepEqual(apply(practice(ep[4],cpu),[28,19]).pos,ep[5])
  const castle=chess([[52,36],[12,28],[62,45],[1,18],[61,34],[6,21],[60,62]])
  assert.equal(castle[7].cells[61],'wr')
  assert.deepEqual(apply(practice(castle[6],cpu),[60,62]).pos,castle[7])
  const cycle=[[62,45],[6,21],[45,62],[21,6]]
  const repeated=chess([...cycle,...cycle])
  assert.equal(apply(practice(repeated[7],cpu),[21,6]).pos.outcome.winner,null)
})
test('Go reviews, consent edits and resumption fold into the latest pass without fake moves',()=>{
  for(const n of [9,13,19]){
    const review=playAll(start('go',n,cpu),[1,0,n,2*n,pass,pass])
    const edited=apply(review,{to:1,control:'mark'})
    const final=apply(edited,accept)
    const frames=replayPositions(record(final))
    assert.equal(frames.length,7)
    assert.deepEqual(clone(frames.at(-1)),clone(final.pos))
    assert.deepEqual(frames.at(-1).go.review.agreed,[0,1])
    const resumed=apply(edited,resume)
    const altered=apply(resumed,n+2)
    const replay=replayPositions(record(altered))
    assert.equal(replay[6].go.review,undefined)
    assert.equal(replay[6].turn,1)
    assert.deepEqual(clone(replay[7]),clone(altered.pos))
    assert.deepEqual(takeBack(resumed).pos,edited.pos)
  }
})
test('Go keeps the exact ko constraint in a practice game',()=>{
  const r=record(playAll(start('go'),[1,10,9,2,19,12,80,20,11]))
  const frame=replayPositions(r).at(-1)
  assert.equal(frame.go.captures[0],1)
  assert.throws(()=>apply(practice(frame,cpu),10),Illegal)
})
test('a full line outlives the undo window and a fork begins at the original ply',()=>{
  let t=start('go',19)
  for(let i=0;i<130;i++)t=apply(t,legal(t.pos)[i%5])
  assert.equal(t.history.length,100)
  const frames=replayPositions(record(t))
  assert.equal(frames.length,131)
  assert.deepEqual(clone(frames.at(-1)),clone(t.pos))
  for(let i=0;i<100;i++)t=takeBack(t)
  assert.equal(t.pos.ply,30)
  assert.equal(replayPositions(record(t)).length,31)
})
test('legacy saves start at the known position, old finished results and broken lines cannot invent moves',()=>{
  const t={pos:play(initial('gomoku'),{to:90}),id:'a'.repeat(32),history:[]}
  const r=record(apply(t,91))
  assert.equal(r.line.start.ply,1)
  assert.deepEqual(replayPositions(r).map(p=>p.ply),[1,2])
  const old={...r,line:undefined}
  assert.equal(hasLine(old),false)
  assert.ok(validResult(old))
  assert.equal(replayPositions(old),null)
  assert.equal(replayPositions({...r,line:{...r.line,steps:[{to:90}]}}),null)
  assert.equal(replayPositions({...r,ply:6}),null)
  const broken=record(practice(initial('shogi'),cpu))
  delete broken.line.start.shogi
  assert.equal(replayPositions(broken),null)
  const instant=record(start('chess'))
  assert.deepEqual(replayPositions(instant),[initial('chess')])
})
