import test from 'node:test'
import assert from 'node:assert/strict'
import {games,initial,play} from '../lib/game.ts'
import {levels} from '../lib/cpu/level.ts'
import * as cpu from '../lib/cpu/engine.ts'

const options=(r=.1,time=0)=>({random:()=>r,time})
const pick=(p,level='easy',r=.1,time=0)=>cpu.decide(p,level,options(r,time))

// Captured from the pre-coach engine at fb93f2a, not from decide().
// Each game continues across the three difficulty levels.
test('変更前と同じ着手と乱数消費順を保つ',()=>{
  const baseline={
    reversi:[[null,44,2],[null,45,1],[null,19,1]],
    chess:[[62,47,2],[1,18,21],[57,42,20]],
    gomoku:[[null,112,1],[null,97,1],[null,111,1]],
    go:[[null,46,2],[null,24,1],[null,60,1]],
    shogi:[[74,65,2],[24,33,31],[56,47,28]]
  }
  for(const kind of games){
    let p=initial(kind)
    for(const [i,level] of levels.entries()){
      let calls=0
      const move=cpu.choose(p,level,{time:0,random:()=>[.07,.86,.48,.77][calls++%4]})
      const [from,to,expected]=baseline[kind][i]
      assert.deepEqual(move,from===null?{to}:{from,to},kind+' '+level)
      assert.equal(calls,expected)
      p=play(p,move)
    }
  }
})

test('解説用に手を選び直さず、同じ乱数・打切りでも通常のCPUと同じ着手を返す',()=>{
  assert.equal(typeof cpu.decide,'function')
  for(const kind of games)for(const level of levels){
    let p=initial(kind)
    for(const r of [.07,.86,.48]){
      const {move,method}=pick(p,level,r)
      assert.deepEqual(move,cpu.choose(p,level,options(r)))
      assert.equal(typeof method,'string')
      p=play(p,move)
    }
  }
})

test('無作為・上位から選ぶ手・唯一の手は、先を読んだ手と区別する',()=>{
  const p=initial('reversi')
  assert.equal(pick(p).method,'random')
  assert.equal(pick(p,'easy',.83).method,'flips')
  p.cells.fill('');p.cells[1]='w';p.cells[2]='b'
  assert.deepEqual(pick(p),{move:{to:0},method:'only'})
  for(const kind of ['chess','shogi']){
    assert.equal(pick(initial(kind)).method,'shortlist')
    assert.equal(pick(initial(kind),'easy',.8).method,'random')
  }
})

test('探索の最初の候補と、比較を完了した手を区別する',()=>{
  for(const kind of ['chess','shogi','reversi']){
    assert.equal(pick(initial(kind),'hard').method,'quick')
  }
  assert.equal(pick(initial('reversi'),'normal',.1,5000).method,'search')
  assert.equal(pick(initial('chess'),'normal',.1,5000).method,'search')
})

test('五目の初手、攻防、即勝ち、チェスのメイトの選択理由',()=>{
  const g=initial('gomoku')
  assert.equal(pick(g).method,'opening')
  assert.equal(pick(g,'normal').method,'center')
  for(const i of [109,110,112,113])g.cells[i]='w'
  assert.deepEqual(pick(g,'normal'),{move:{to:111},method:'block'})
  for(const i of [79,80,81,82])g.cells[i]='b'
  for(const l of levels)assert.equal(pick(g,l).method,'win')
  const p=[[53,45],[12,28],[54,38]].reduce((p,[from,to])=>play(p,{from,to}),initial('chess'))
  assert.equal(pick(p,'normal').method,'win')
})

test('囲碁の候補選択とパスに応じた終局案内を区別する',()=>{
  const p=initial('go')
  assert.equal(pick(p).method,'goPool')
  assert.equal(pick(p,'normal').method,'goTop')
  assert.equal(pick(p,'hard').method,'goReply')
  assert.equal(pick(play(p,{control:'pass',to:-1})).method,'answerPass')
  assert.equal(pick({...p,ply:163}).method,'longGame')
  p.cells.fill('b')
  assert.equal(pick(p).method,'noGain')
})

test('対局のWorkerは解説を求められた時だけ選択方法を添える',async()=>{
  const saved=globalThis.self
  const messages=[]
  try{
    globalThis.self={postMessage:v=>messages.push(v)}
    await import('../lib/cpu/worker.ts')
    const data={pos:initial('gomoku'),level:'normal'}
    self.onmessage({data})
    self.onmessage({data:{...data,coach:true}})
    assert.deepEqual(messages,[{to:112},{move:{to:112},method:'center'}])
  }finally{globalThis.self=saved}
})

test('探索時だけCPUが実際に調べた合法な返しを添え、時間切れや無作為選択では作らない',()=>{
  for(const kind of games){
    let p=initial(kind)
    if(kind==='gomoku')p=play(p,{to:112})
    const d=pick(p,kind==='gomoku'||kind==='go'?'hard':'normal',.23,kind==='gomoku'?350:5000)
    assert.ok(d.reply,kind+' '+d.method)
    const after=play(p,d.move)
    assert.notEqual(after.turn,p.turn)
    assert.doesNotThrow(()=>play(after,d.reply))
    assert.equal(pick(p,'easy',.71).reply,undefined)
    if(kind!=='go')assert.equal(pick(p,'hard',.22,0).reply,undefined)
  }
})

test('やさしい囲碁の抽選範囲が変わる境界で選択方法だけを区別する',()=>{
  for(const [size,wide,narrow] of [[9,34,38],[13,66,119],[19,29,319]]){
    for(const [chance,to,method] of [[.54,wide,'goPool'],[.55,narrow,'goShortlist']]){
      let calls=0
      const d=cpu.decide(initial('go',size),'easy',{random:()=>++calls===1?chance:.81})
      assert.deepEqual(d,{move:{to},method})
      assert.equal(calls,2)
    }
  }
})
