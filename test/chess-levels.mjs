import assert from 'node:assert/strict'
import test from 'node:test'
import {Chess} from 'chess.js'
import {explain} from '../lib/coach/explain.ts'
import {chessAt,chessHistory,chessName,chessRank} from '../lib/cpu/chessLevels.ts'
import {chessOrder} from '../lib/cpu/chessOrder.ts'
import {profileMove} from '../lib/cpu/chessSearch.ts'
import {decide} from '../lib/cpu/engine.ts'
import {ladderOf} from '../lib/cpu/ladder.ts'
import {levels} from '../lib/cpu/level.ts'
import {isOpponent,strengthKey,strengthName,strengthOf} from '../lib/cpu/opponent.ts'
import {reversiAt} from '../lib/cpu/reversiLevels.ts'
import {initial,play} from '../lib/game.ts'
import {continueCoach,cpuTurn,localTurn,practice,restart,start,startCoach,surrender,takeBack} from '../lib/local.ts'
import {lastOpponent,rememberOpponent} from '../lib/player/localGames.ts'
import {validEntry} from '../lib/player/records.ts'
import {packGame,unpackGame} from '../lib/player/suspended.ts'
import {byLevel,localResult,validResult} from '../lib/results.ts'
import {player} from '../scripts/chess/player.mjs'
import {duel,trialRandom} from '../scripts/levels/match.mjs'

const opponent=(n,human=0)=>({...chessAt(n),human})
const valid=(key,data)=>validEntry({key,value:JSON.stringify(data),revision:0})
const e4={from:52,to:36}
const seeded=(value=43)=>()=>(value=value*48271%2147483647)/2147483647
const square=s=>(8-Number(s[1]))*8+s.charCodeAt(0)-97

test('ten levels keep the original three at 1, 4 and 7',()=>{
  assert.equal(chessOrder.length,10)
  assert.equal(new Set(chessOrder).size,10)
  assert.deepEqual(levels.map(level=>chessRank({level})),[1,4,7])
  assert.deepEqual([1,4,7].map(n=>chessAt(n)),levels.map(level=>({level})))
  assert.deepEqual(chessOrder.map((_,i)=>chessAt(i+1).level),
    ['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard'])
  for(let n=1;n<=10;n++){
    const cpu=opponent(n,1)
    assert.equal(chessRank(cpu),n)
    assert.equal(strengthKey(cpu),chessOrder[n-1])
    assert.equal(strengthName('chess',cpu),'Lv.'+n)
    assert.ok(isOpponent(cpu,'chess'))
    assert.deepEqual(strengthOf(cpu),chessAt(n))
  }
  for(const n of [0,11,.5,NaN,'4'])assert.throws(()=>chessAt(n))
  assert.equal(ladderOf('chess').size,10)
  assert.equal(ladderOf('reversi').size,100)
  assert.equal(ladderOf('gomoku').size,10)
  assert.equal(ladderOf('go').size,10)
  for(const kind of ['shogi','constructor','toString'])assert.equal(ladderOf(kind),undefined)
  assert.equal(strengthName('shogi',{level:'normal'}),'ふつう')
})

test('unknown, inconsistent and cross-game strategies are refused everywhere',()=>{
  const cpu=opponent(9),game=start('chess',undefined,cpu)
  const result=localResult(surrender(game)),data=JSON.parse(packGame(game)),key='banbiyori-cpu-v1-chess'
  assert.ok(valid(key,data)&&validResult(result))
  for(const invalid of [{chessId:'c1-4999'},{chessId:'c1-999999'},{chessId:9},{chessId:null},{chessId:'easy'},{chessId:'normal'},
    {level:'normal'},{level:undefined},{reversiId:reversiAt(90).reversiId}]){
    const bad={...cpu,...invalid}
    assert.ok(!isOpponent(bad,'chess'),JSON.stringify(invalid))
    assert.ok(!valid('banbiyori-settings-v1-chess',bad))
    assert.ok(!valid(key,{...data,cpu:bad}))
    assert.ok(!validResult({...result,...invalid}))
  }
  assert.throws(()=>decide(game.pos,'hard',{chessId:'c1-4999'}))
  assert.throws(()=>decide(game.pos,'normal',{chessId:cpu.chessId}))
  for(const kind of ['shogi','reversi'])assert.throws(()=>decide(initial(kind),cpu.level,cpu))
  assert.ok(!isOpponent(cpu,'shogi')&&!isOpponent(cpu,'reversi'))
  assert.ok(!validResult({...result,mode:'shared',level:undefined}))
  assert.ok(!isOpponent({...reversiAt(90),human:0},'chess'))
})

test('settings, undo, rematch, practice and results keep the exact opponent',()=>{
  const storage=new Map(),prev=globalThis.localStorage
  try{
    globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,v)=>storage.set(key,v)}
    assert.equal(chessRank(lastOpponent('chess')),4)
    for(const n of [2,5,10]){
      const cpu=opponent(n)
      rememberOpponent('chess',cpu)
      assert.deepEqual(lastOpponent('chess'),cpu)
      assert.ok(valid('banbiyori-settings-v1-chess',cpu))
      for(const [name,t] of [['cpu',start('chess',undefined,cpu)],['coach',startCoach('chess',undefined,cpu)],['practice',practice(initial('chess'),cpu)]]){
        const restored=unpackGame('banbiyori-'+name+'-v1-chess',packGame(localTurn(t,e4)))
        for(const game of [restored,restart(restored),takeBack(restored)])assert.deepEqual(game.cpu,cpu)
        const row=localResult(surrender(restored))
        assert.ok(validResult(row)&&valid('banbiyori-result-v1-'+row.id,row))
        assert.equal(row.chessId,cpu.chessId)
        const rows=[row,{...row,chessId:undefined},{...row,chessId:opponent(9).chessId}]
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
    assert.ok(valid('banbiyori-settings-v1-chess',cpu))
    const raw=packGame(localTurn(start('chess',undefined,cpu),e4))
    assert.ok(!raw.includes('chessId'))
    const saved=unpackGame('banbiyori-cpu-v1-chess',raw)
    assert.deepEqual(saved.cpu,cpu)
    const row=localResult(surrender(saved))
    assert.equal(strengthName('chess',row),'Lv.'+n)
    assert.deepEqual(chessHistory(new Set([level])),[{level}])
  }
})

test('a strategy that leaves the ranking keeps its name, category and rematch',()=>{
  const cpu=chessAt(5),known=chessOrder.filter(id=>id.startsWith('c1-'))
  const ranking=chessOrder.map(id=>id===cpu.chessId?'c1-3001':id)
  assert.equal(chessRank(cpu,ranking,known),null)
  assert.equal(chessName(cpu,ranking,known),'旧CPU #'+(known.indexOf(cpu.chessId)+1))
  assert.throws(()=>chessRank({level:'normal',chessId:'c1-3002'},ranking,known))
  const at=chessOrder.indexOf(cpu.chessId)
  try{
    chessOrder[at]='c1-3001'
    assert.ok(isOpponent({...cpu,human:0},'chess'))
    assert.match(strengthName('chess',cpu),/^旧CPU #\d+$/)
    assert.deepEqual(chessHistory(new Set([cpu.chessId,'easy'])),[{level:'easy'},cpu])
    assert.ok(decide(initial('chess'),cpu.level,cpu).move)
    assert.ok(!isOpponent({level:'normal',chessId:'c1-3001',human:0},'chess'),'an unpublished ID stays invalid')
  }finally{chessOrder[at]=cpu.chessId}
})

test('the game plays the same moves as the measured matches',()=>{
  for(const [a,b] of [[2,3],[5,6]]){
    const ids=[a,b].map(n=>chessOrder[n-1])
    const actual=[0,1].map(seat=>{
      const tape=trialRandom('same',0,seat)
      let pos=initial('chess')
      while(!pos.outcome){
        const role=pos.turn===seat?0:1,cpu=chessAt(role?b:a)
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
// Whole games reach mates, promotions, forced moves and drawn endings.
test('whole coached games accept, explain and restore every CPU move at each level',()=>{
  const used=new Set()
  for(let n=1;n<=10;n++)for(const human of [0,1]){
    if(n===7&&human)continue
    const random=seeded(100*n+human)
    let t=startCoach('chess',undefined,opponent(n,human))
    while(!t.pos.outcome){
      if(cpuTurn(t)){
        // Short clocks keep the test quick; the choice of move is irrelevant.
        const d=decide(t.pos,t.cpu.level,{...t.cpu,random,time:n===7?40:60})
        used.add(d.method)
        const next=localTurn(t,d.move,true,d.method,d.reply)
        assert.ok(explain(next.coach.note,next.pos).why)
        if(!next.pos.outcome){
          const saved=unpackGame('banbiyori-coach-v1-chess',packGame(next))
          assert.deepEqual(saved?.pos,next.pos)
          assert.deepEqual(saved.coach,next.coach)
        }
        t=continueCoach(next)
      }else{
        // A random player gets mated; a strong one gives checks with one reply.
        const moves=new Chess(t.pos.fen).moves({verbose:true}),m=moves[Math.floor(random()*moves.length)]
        const action=human?profileMove(t.pos,6000,{random}).move:{from:square(m.from),to:square(m.to),promotion:m.promotion}
        t=continueCoach(localTurn(t,action))
      }
    }
  }
  for(const method of ['only','random','win','search'])assert.ok(used.has(method),method)
})

test('a slow device stops the worker search before the page gives up',async()=>{
  const self=globalThis.self,{now}=performance,replies=[]
  let reads=0
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts?slow')
    performance.now=()=>3000*reads++
    globalThis.self.onmessage({data:{pos:initial('chess'),...opponent(10)}})
  }finally{
    performance.now=now
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
  assert.ok(reads>=2,'the time limit is used')
  assert.equal(replies[0].chessId,chessAt(10).chessId)
  assert.ok(play(initial('chess'),replies[0].decision.move))
  // Only the first depth finished, so there is no reply to show.
  assert.equal(replies[0].decision.reply,undefined)
})

test('the worker names its chess strategy and leaves the older replies unchanged',async()=>{
  const self=globalThis.self,replies=[]
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts')
    const pos=initial('chess'),cpu=opponent(5)
    globalThis.self.onmessage({data:{pos,...cpu}})
    globalThis.self.onmessage({data:{pos,level:'easy'}})
    globalThis.self.onmessage({data:{pos,level:'easy',coach:true}})
    assert.equal(replies[0].chessId,cpu.chessId)
    assert.ok(play(pos,replies[0].decision.move))
    assert.ok(play(pos,replies[1]))
    assert.ok(play(pos,replies[2].move)&&replies[2].method)
  }finally{
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
})
