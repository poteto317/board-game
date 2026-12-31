import test from 'node:test'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {games,initial,legal,play,Illegal} from '../lib/game.ts'
import {choose} from '../lib/cpu/engine.ts'
import {levels} from '../lib/cpu/level.ts'
import {isOpponent} from '../lib/cpu/opponent.ts'
import {start,cpuTurn,takeBack,localTurn,surrender} from '../lib/local.ts'

const seeded=(s=43)=>()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)
const config=(human=0,level='normal')=>({human,level})
const calc=(pos,level='hard',time=200)=>choose(pos,level,{random:seeded(),time})
const sequence=(kind,moves)=>moves.reduce((p,a)=>play(p,Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a),initial(kind))

test('ordinary CPU result validators load without the Reversi ranking or catalog',()=>{
  const block=`export function resolve(id,context,next){
    if(id.endsWith('/reversiOrder.ts')||id.endsWith('/reversiCatalog.json'))throw Error('Unexpected Reversi data dependency')
    return next(id,context)
  }`
  execFileSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',`
    import {register} from 'node:module'
    register('data:text/javascript,'+encodeURIComponent(${JSON.stringify(block)}))
    await import('./lib/bowling/result.ts')
    await import('./lib/memory/result.ts')
  `],{cwd:new URL('../',import.meta.url),windowsHide:true})
})

test('Every CPU and level plays legal moves for both seats without mutating input',()=>{
  for(const kind of games)for(const level of levels){
    let p=initial(kind)
    for(let n=0;n<6&&!p.outcome;n++){
      const copy=structuredClone(p)
      const action=calc(p,level,12)
      assert.deepEqual(p,copy)
      p=play(p,action)
      assert.equal(p.ply,n+1)
    }
  }
})
test('Zero time still yields a valid action, and invalid saved settings are rejected',()=>{
  for(const kind of games)for(const level of levels){
    const p=initial(kind)
    assert.doesNotThrow(()=>play(p,calc(p,level,0)))
  }
  assert(!isOpponent(null));assert(!isOpponent({level:'easy',human:2}))
  assert(!isOpponent({level:'bad',human:0}));assert(isOpponent(config()))
})
test('The CPU cannot play the human turn, and undo removes the full response',()=>{
  for(const kind of games)for(const side of [0,1]){
    let t=start(kind,undefined,config(side))
    if(side===1){
      assert(cpuTurn(t))
      assert.throws(()=>localTurn(t,calc(t.pos,'easy')),Illegal)
      t=localTurn(t,calc(t.pos,'easy'),true)
      assert.equal(t.history.length,0)
    }
    const before=t
    assert.throws(()=>localTurn(t,calc(t.pos,'easy'),true),Illegal)
    const pending=localTurn(t,calc(t.pos,'easy'))
    assert(cpuTurn(pending))
    assert.equal(surrender(pending).pos.outcome.winner,1-side)
    assert.deepEqual(takeBack(pending),before)
    const after=localTurn(pending,calc(pending.pos,'easy'),true)
    assert.deepEqual(takeBack(after),before)
    assert(!cpuTurn(surrender(after)))
  }
})
test('Reversi traps an open corner and handles automatic passes until the board ends',()=>{
  const p=initial('reversi')
  // Use a forced corner win. A lone unopposed corner in an opening
  // position can be safely postponed by a deeper search.
  p.cells.fill('')
  for(const i of [8,9])p.cells[i]='w'
  for(const i of [16,17,18])p.cells[i]='b'
  assert.deepEqual(legal(p),[0,1,2])
  for(const l of ['normal','hard']){
    const action=calc(p,l,1200)
    assert.equal(action.to,0)
    assert.equal(play(p,action).outcome.winner,0)
  }
  const random=seeded(99)
  let pass=false
  for(let i=0;i<10&&!pass;i++){
    let t=start('reversi',undefined,config(i%2))
    while(!t.pos.outcome){
      const action=choose(t.pos,'easy',{random})
      t=localTurn(t,action,cpuTurn(t))
      if(t.pos.passed===t.cpu.human){
        pass=true
        const n=t.history.length
        assert(cpuTurn(t))
        t=localTurn(t,calc(t.pos,'normal'),true)
        assert.equal(t.history.length,n)
        if(n)assert.equal(takeBack(t).pos.turn,t.cpu.human)
      }
    }
    assert(!cpuTurn(t))
  }
  assert(pass)
})
test('Gomoku blocks a broken four, wins immediately, and sees an open four',()=>{
  const p=initial('gomoku')
  for(const i of [109,110,112,113])p.cells[i]='w'
  for(const level of ['normal','hard'])assert.equal(calc(p,level).to,111)
  for(const i of [79,80,81,82])p.cells[i]='b'
  for(const l of levels)assert.equal(play(p,calc(p,l)).outcome.winner,0)
  const q=initial('gomoku')
  for(const i of [111,112,113])q.cells[i]='b'
  assert([110,114].includes(calc(q).to))
})
test('Chess seizes mate and promotes, including under a small time budget',()=>{
  const p=sequence('chess',[[53,45],[12,28],[54,38]])
  for(const level of ['normal','hard']){
    const checkmate=play(p,calc(p,level))
    assert.equal(checkmate.outcome.reason,'チェックメイト')
    assert.equal(checkmate.outcome.winner,1)
    assert.throws(()=>calc(checkmate))
  }
  const pawn=initial('chess')
  pawn.fen='7k/P7/8/8/8/8/8/5K2 w - - 0 1'
  const a=calc(pawn)
  assert.equal(a.promotion,'q')
  assert.equal(play(pawn,a).cells[0],'wq')
})
test('Shogi finds a mating hand drop and respects mandatory promotion',()=>{
  const p=sequence('shogi',[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12]])
  for(const l of ['normal','hard']){
    const a=calc(p,l)
    assert.equal(play(p,a).outcome?.reason,'詰み')
    assert.equal(a.drop,'g')
  }
  const q=initial('shogi')
  q.cells.fill('');q.cells[80]='bk';q.cells[8]='wk';q.cells[9]='bp';q.cells[0]='wr'
  const action=calc(q)
  assert.equal(action.promotion,'+')
  assert.equal(play(q,action).cells[0],'bP')
})
test('Go can capture, pass, alter the review, resume and finalize as either color',()=>{
  for(const size of [9,13,19]){
    const p=initial('go',size)
    p.cells[0]='w';p.cells[1]='b'
    for(const level of ['normal','hard'])assert.equal(calc(p,level).to,size)
    for(const human of [0,1]){
      let t=start('go',size,config(human))
      if(cpuTurn(t))t=localTurn(t,calc(t.pos,'easy'),true)
      t=localTurn(t,{to:size+1})
      t=localTurn(t,calc(t.pos,'normal'),true)
      t=localTurn(t,{control:'pass',to:-1})
      assert.equal(calc(t.pos).control,'pass')
      t=localTurn(t,calc(t.pos),true)
      assert(!cpuTurn(t))
      assert.throws(()=>calc(t.pos))
      const corrected=localTurn(t,{control:'mark',to:size+1})
      assert(corrected.pos.go.review.dead.includes(size+1))
      const resumed=localTurn(corrected,{control:'resume',to:-1})
      assert(cpuTurn(resumed))
      assert(!resumed.pos.go.review)
      const final=localTurn(t,{control:'accept',to:-1})
      assert(final.pos.outcome)
      assert(!cpuTurn(final))
      assert.deepEqual(final.pos.go.review.agreed,[human,1-human])
    }
  }
})
test('Go passes when no useful legal point remains',()=>{
  const p=initial('go')
  p.cells.fill('b');p.cells[10]='';p.cells[70]=''
  assert(legal(p).length)
  for(const level of levels)assert.equal(calc(p,level).control,'pass')
})
