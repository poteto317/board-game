import assert from 'node:assert/strict'
import test from 'node:test'
import {explain} from '../lib/coach/explain.ts'
import {gomokuAt,gomokuHistory,gomokuName,gomokuRank} from '../lib/cpu/gomokuLevels.ts'
import {chessAt} from '../lib/cpu/chessLevels.ts'
import {gomokuOrder} from '../lib/cpu/gomokuOrder.ts'
import {gomokuMove} from '../lib/cpu/gomokuSearch.ts'
import {decide} from '../lib/cpu/engine.ts'
import {ladderOf} from '../lib/cpu/ladder.ts'
import {levels,strategyFields} from '../lib/cpu/level.ts'
import {isOpponent,strategyId,strengthKey,strengthName,strengthOf} from '../lib/cpu/opponent.ts'
import {reversiAt} from '../lib/cpu/reversiLevels.ts'
import {initial,play} from '../lib/game.ts'
import {continueCoach,cpuTurn,localTurn,practice,restart,start,startCoach,surrender,takeBack} from '../lib/local.ts'
import {lastOpponent,rememberOpponent} from '../lib/player/localGames.ts'
import {validEntry} from '../lib/player/records.ts'
import {packGame,unpackGame} from '../lib/player/suspended.ts'
import {byLevel,localResult,validResult} from '../lib/results.ts'
import {player} from '../scripts/gomoku/player.mjs'
import {duel,trialRandom} from '../scripts/levels/match.mjs'

const opponent=(n,human=0)=>({...gomokuAt(n),human})
const valid=(key,data)=>validEntry({key,value:JSON.stringify(data),revision:0})
const middle={to:112}
const seeded=(value=43)=>()=>(value=value*48271%2147483647)/2147483647

test('ten levels keep the original three at 1, 4 and 7',()=>{
  assert.equal(gomokuOrder.length,10)
  assert.equal(new Set(gomokuOrder).size,10)
  assert.deepEqual(levels.map(level=>gomokuRank({level})),[1,4,7])
  assert.deepEqual([1,4,7].map(n=>gomokuAt(n)),levels.map(level=>({level})))
  assert.deepEqual(gomokuOrder.map((_,i)=>gomokuAt(i+1).level),
    ['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard'])
  for(let n=1;n<=10;n++){
    const cpu=opponent(n,1)
    assert.equal(gomokuRank(cpu),n)
    assert.equal(strengthKey(cpu),gomokuOrder[n-1])
    assert.equal(strengthName('gomoku',cpu),'Lv.'+n)
    assert.ok(isOpponent(cpu,'gomoku'))
    assert.deepEqual(strengthOf(cpu),gomokuAt(n))
  }
  for(const n of [0,11,.5,NaN,'4'])assert.throws(()=>gomokuAt(n))
  assert.equal(ladderOf('gomoku').size,10)
  assert.equal(strengthName('shogi',{level:'normal'}),'ふつう')
})

test('unknown, inconsistent and cross-game strategies are refused everywhere',()=>{
  const cpu=opponent(9),game=start('gomoku',undefined,cpu)
  const result=localResult(surrender(game)),data=JSON.parse(packGame(game)),key='banbiyori-cpu-v1-gomoku'
  assert.ok(valid(key,data)&&validResult(result))
  for(const invalid of [{gomokuId:'g1-4998'},{gomokuId:'g1-999999'},{gomokuId:9},{gomokuId:null},{gomokuId:'easy'},{gomokuId:'normal'},
    {level:'normal'},{level:undefined},{reversiId:reversiAt(90).reversiId},{chessId:chessAt(9).chessId}]){
    const bad={...cpu,...invalid}
    assert.ok(!isOpponent(bad,'gomoku'),JSON.stringify(invalid))
    assert.ok(!valid('banbiyori-settings-v1-gomoku',bad))
    assert.ok(!valid(key,{...data,cpu:bad}))
    assert.ok(!validResult({...result,...invalid}))
  }
  assert.throws(()=>decide(game.pos,'hard',{gomokuId:'g1-4998'}))
  assert.throws(()=>decide(game.pos,'normal',{gomokuId:cpu.gomokuId}))
  for(const kind of ['shogi','reversi','chess'])assert.throws(()=>decide(initial(kind),cpu.level,cpu))
  assert.ok(!isOpponent(cpu,'shogi')&&!isOpponent(cpu,'reversi'))
  assert.ok(!validResult({...result,mode:'shared',level:undefined}))
  for(const other of [reversiAt(90),chessAt(9)])assert.ok(!isOpponent({...other,human:0},'gomoku'))
  for(const field of strategyFields){
    assert.equal(strategyId({level:'easy',[field]:'x'}),'x')
    assert.deepEqual(strengthOf({level:'easy',[field]:'x',human:0}),{level:'easy',[field]:'x'})
  }
  assert.equal(strategyId({level:'easy'}),undefined)
  for(const field of strategyFields)assert.ok(!validResult({...result,mode:'shared',level:undefined,gomokuId:undefined,[field]:cpu.gomokuId}))
})

test('settings, undo, rematch, practice and results keep the exact opponent',()=>{
  const storage=new Map(),prev=globalThis.localStorage
  try{
    globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,v)=>storage.set(key,v)}
    assert.equal(gomokuRank(lastOpponent('gomoku')),4)
    for(const n of [2,5,10]){
      const cpu=opponent(n)
      rememberOpponent('gomoku',cpu)
      assert.deepEqual(lastOpponent('gomoku'),cpu)
      assert.ok(valid('banbiyori-settings-v1-gomoku',cpu))
      for(const [name,t] of [['cpu',start('gomoku',undefined,cpu)],['coach',startCoach('gomoku',undefined,cpu)],['practice',practice(initial('gomoku'),cpu)]]){
        const restored=unpackGame('banbiyori-'+name+'-v1-gomoku',packGame(localTurn(t,middle)))
        for(const game of [restored,restart(restored),takeBack(restored)])assert.deepEqual(game.cpu,cpu)
        const row=localResult(surrender(restored))
        assert.ok(validResult(row)&&valid('banbiyori-result-v1-'+row.id,row))
        assert.equal(row.gomokuId,cpu.gomokuId)
        const rows=[row,{...row,gomokuId:undefined},{...row,gomokuId:opponent(9).gomokuId}]
        assert.equal(byLevel(rows,strengthKey(cpu),row.mode).played,1)
        assert.equal(byLevel(rows,cpu.level,row.mode).played,1)
      }
    }
  }finally{
    if(prev===undefined)delete globalThis.localStorage
    else globalThis.localStorage=prev
  }
})

test('settings, saves and results from before the levels still load as Lv.1, 4 and 7',()=>{
  for(const [level,n] of [['easy',1],['normal',4],['hard',7]]){
    const cpu={level,human:0}
    assert.ok(valid('banbiyori-settings-v1-gomoku',cpu))
    const raw=packGame(localTurn(start('gomoku',undefined,cpu),middle))
    assert.ok(!raw.includes('gomokuId'))
    const saved=unpackGame('banbiyori-cpu-v1-gomoku',raw)
    assert.deepEqual(saved.cpu,cpu)
    const row=localResult(surrender(saved))
    assert.equal(strengthName('gomoku',row),'Lv.'+n)
    assert.deepEqual(gomokuHistory(new Set([level])),[{level}])
  }
})

test('a strategy that leaves the ranking keeps its name, category and rematch',()=>{
  const cpu=gomokuAt(5),known=gomokuOrder.filter(id=>id.startsWith('g1-'))
  const ranking=gomokuOrder.map(id=>id===cpu.gomokuId?'g1-3003':id)
  assert.equal(gomokuRank(cpu,ranking,known),null)
  assert.equal(gomokuName(cpu,ranking,known),'旧CPU #'+(known.indexOf(cpu.gomokuId)+1))
  assert.throws(()=>gomokuRank({level:'normal',gomokuId:'g1-3004'},ranking,known))
  const at=gomokuOrder.indexOf(cpu.gomokuId)
  try{
    gomokuOrder[at]='g1-3003'
    assert.ok(isOpponent({...cpu,human:0},'gomoku'))
    assert.match(strengthName('gomoku',cpu),/^旧CPU #\d+$/)
    assert.deepEqual(gomokuHistory(new Set([cpu.gomokuId,'easy'])),[{level:'easy'},cpu])
    assert.ok(decide(initial('gomoku'),cpu.level,cpu).move)
    assert.ok(!isOpponent({level:'normal',gomokuId:'g1-3003',human:0},'gomoku'),'an unpublished ID stays invalid')
  }finally{gomokuOrder[at]=cpu.gomokuId}
})

test('the game plays the same moves as the measured matches',()=>{
  for(const [a,b] of [[2,3],[5,6]]){
    const ids=[a,b].map(n=>gomokuOrder[n-1])
    const actual=[0,1].map(seat=>{
      const tape=trialRandom('same',0,seat)
      let pos=initial('gomoku')
      while(!pos.outcome){
        const role=pos.turn===seat?0:1,cpu=gomokuAt(role?b:a)
        const d=decide(pos,cpu.level,{...cpu,random:tape(pos.ply,role)})
        assert.deepEqual(Object.keys(d).filter(k=>!['move','method','reply'].includes(k)),[])
        pos=play(pos,d.move)
      }
      return pos.outcome.winner===null?1:pos.outcome.winner===seat?2:0
    })
    assert.deepEqual(actual,duel(player,...ids,'same',0))
  }
})

// The lesson checks every reason and reply again, and once more on restore.
test('whole coached games accept, explain and restore every CPU move at each level',()=>{
  const used=new Set()
  for(let n=1;n<=10;n++)for(const human of [0,1])for(const strong of [false,true]){
    const random=seeded(100*n+10*human+Number(strong))
    let t=startCoach('gomoku',undefined,opponent(n,human))
    while(!t.pos.outcome){
      if(cpuTurn(t)){
        // Short clocks keep the test quick; the choice of move is irrelevant.
        const d=decide(t.pos,t.cpu.level,{...t.cpu,random,time:40})
        used.add(d.method)
        const next=localTurn(t,d.move,true,d.method,d.reply)
        assert.ok(explain(next.coach.note,next.pos).why)
        if(!next.pos.outcome){
          const saved=unpackGame('banbiyori-coach-v1-gomoku',packGame(next))
          assert.deepEqual(saved?.pos,next.pos)
          assert.deepEqual(saved.coach,next.coach)
        }
        t=continueCoach(next)
      }else{
        // A random player loses quickly; a strong one makes fours to block.
        const free=t.pos.cells.flatMap((c,i)=>c?[]:[i])
        t=continueCoach(localTurn(t,strong?gomokuMove(t.pos,7000,{random}).move:{to:free[Math.floor(random()*free.length)]}))
      }
    }
  }
  for(const method of ['opening','center','nearby','win','block','fork','search'])assert.ok(used.has(method),method)
})

test('one explanation fits every way a move is searched',()=>{
  const why=(pos,cpu)=>{
    const d=decide(pos,cpu.level,{...cpu,random:seeded(3)})
    return [d.method,explain({before:pos,move:d.move,actor:pos.turn,method:d.method,reply:d.reply},play(pos,d.move)).why]
  }
  const quiet=[112,97,128].reduce((pos,to)=>play(pos,{to}),initial('gomoku'))
  const text='並んだ石の形や先の進行を比べて選びました。最善の手とは限りません。'
  for(const cpu of [{level:'hard'},gomokuAt(6),gomokuAt(10)])assert.deepEqual(why(quiet,cpu),['search',text])
  const note=(kind,to)=>{
    const before=initial(kind),move=kind==='chess'?{from:52,to:36}:kind==='shogi'?{from:60,to:51}:{to}
    return explain({before,move,actor:0,method:'search'},play(before,move)).why
  }
  assert.match(note('chess'),/ランダムな誤差/)
  assert.match(note('shogi'),/駒の損得や王の守り/)
  assert.match(note('reversi',19),/角の取りやすさ/)
})

test('a slow device stops the worker search before the page gives up',async()=>{
  const self=globalThis.self,{now}=performance,replies=[]
  let reads=0
  // The first move is fixed, so start after a few stones.
  const pos=[112,97,128,96].reduce((p,to)=>play(p,{to}),initial('gomoku'))
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts?slow')
    performance.now=()=>3000*reads++
    globalThis.self.onmessage({data:{pos,...opponent(10)}})
  }finally{
    performance.now=now
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
  assert.ok(reads>=2,'the time limit is used')
  assert.equal(replies[0].gomokuId,gomokuAt(10).gomokuId)
  assert.ok(play(pos,replies[0].decision.move))
  // Only the first depth finished, so there is no reply to show.
  assert.equal(replies[0].decision.reply,undefined)
})

test('the worker names its gomoku strategy and leaves the older replies unchanged',async()=>{
  const self=globalThis.self,replies=[]
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts')
    const pos=initial('gomoku'),cpu=opponent(5)
    globalThis.self.onmessage({data:{pos,...cpu}})
    globalThis.self.onmessage({data:{pos,level:'easy'}})
    globalThis.self.onmessage({data:{pos,level:'easy',coach:true}})
    assert.equal(replies[0].gomokuId,cpu.gomokuId)
    assert.ok(play(pos,replies[0].decision.move))
    assert.ok(play(pos,replies[1]))
    assert.ok(play(pos,replies[2].move)&&replies[2].method)
  }finally{
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
})
