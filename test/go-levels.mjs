import assert from 'node:assert/strict'
import test from 'node:test'
import {explain} from '../lib/coach/explain.ts'
import {goAt,goHistory,goName,goRank} from '../lib/cpu/goLevels.ts'
import {chessAt} from '../lib/cpu/chessLevels.ts'
import {gomokuAt} from '../lib/cpu/gomokuLevels.ts'
import {goOrder} from '../lib/cpu/goOrder.ts'
import {goMove} from '../lib/cpu/goSearch.ts'
import {decide} from '../lib/cpu/engine.ts'
import {ladderOf} from '../lib/cpu/ladder.ts'
import {levels,strategyFields} from '../lib/cpu/level.ts'
import {isOpponent,strategyId,strengthKey,strengthName,strengthOf} from '../lib/cpu/opponent.ts'
import {reversiAt} from '../lib/cpu/reversiLevels.ts'
import {initial,play} from '../lib/game.ts'
import {goSizes} from '../lib/go.ts'
import {continueCoach,cpuTurn,localTurn,practice,restart,start,startCoach,surrender,takeBack} from '../lib/local.ts'
import {lastOpponent,rememberOpponent} from '../lib/player/localGames.ts'
import {validEntry} from '../lib/player/records.ts'
import {packGame,unpackGame} from '../lib/player/suspended.ts'
import {byLevel,localResult,validResult} from '../lib/results.ts'
import {player} from '../scripts/go/player.mjs'
import {trialRandom} from '../scripts/levels/match.mjs'

const opponent=(n,human=0)=>({...goAt(n),human})
const valid=(key,data)=>validEntry({key,value:JSON.stringify(data),revision:0})
const middle={to:40}
const seeded=(value=43)=>()=>(value=value*48271%2147483647)/2147483647

test('ten levels keep two original CPUs, and "Strong" stands for a new Level 7',()=>{
  assert.equal(goOrder.length,10)
  assert.equal(new Set(goOrder).size,10)
  assert.deepEqual(levels.map(level=>goRank({level})),[1,4,null])
  assert.deepEqual([1,4].map(n=>goAt(n)),[{level:'easy'},{level:'normal'}])
  assert.ok(goAt(7).goId&&goAt(7).level==='hard')
  assert.deepEqual(ladderOf('go').marks,{easy:1,normal:4,hard:7})
  for(const kind of ['reversi','chess','gomoku']){
    const ladder=ladderOf(kind)
    for(const level of levels)assert.equal(ladder.marks[level],ladder.rank({level}),kind)
  }
  assert.deepEqual(goOrder.map((_,i)=>goAt(i+1).level),
    ['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard'])
  for(let n=1;n<=10;n++){
    const cpu=opponent(n,1)
    assert.equal(goRank(cpu),n)
    assert.equal(strengthKey(cpu),goOrder[n-1])
    assert.equal(strengthName('go',cpu),'Lv.'+n)
    assert.ok(isOpponent(cpu,'go'))
    assert.deepEqual(strengthOf(cpu),goAt(n))
  }
  for(const n of [0,11,.5,NaN,'4'])assert.throws(()=>goAt(n))
  assert.equal(ladderOf('go').size,10)
  assert.equal(strengthName('shogi',{level:'normal'}),'ふつう')
})

test('unknown, inconsistent and cross-game strategies are refused everywhere',()=>{
  const cpu=opponent(9),game=start('go',undefined,cpu)
  const result=localResult(surrender(game)),data=JSON.parse(packGame(game)),key='banbiyori-cpu-v1-go'
  assert.ok(valid(key,data)&&validResult(result))
  for(const invalid of [{goId:'i1-4998'},{goId:'i1-999999'},{goId:9},{goId:null},{goId:'easy'},{goId:'normal'},
    {level:'normal'},{level:undefined},{reversiId:reversiAt(90).reversiId},{chessId:chessAt(9).chessId},{goId:'hard'}]){
    const bad={...cpu,...invalid}
    assert.ok(!isOpponent(bad,'go'),JSON.stringify(invalid))
    assert.ok(!valid('banbiyori-settings-v1-go',bad))
    assert.ok(!valid(key,{...data,cpu:bad}))
    assert.ok(!validResult({...result,...invalid}))
  }
  assert.throws(()=>decide(game.pos,'hard',{goId:'i1-4998'}))
  assert.throws(()=>decide(game.pos,'normal',{goId:cpu.goId}))
  for(const kind of ['shogi','reversi','chess','gomoku'])assert.throws(()=>decide(initial(kind),cpu.level,cpu))
  assert.ok(!isOpponent(cpu,'shogi')&&!isOpponent(cpu,'reversi'))
  assert.ok(!validResult({...result,mode:'shared',level:undefined}))
  for(const other of [reversiAt(90),chessAt(9),gomokuAt(9)])assert.ok(!isOpponent({...other,human:0},'go'))
  for(const field of strategyFields){
    assert.equal(strategyId({level:'easy',[field]:'x'}),'x')
    assert.deepEqual(strengthOf({level:'easy',[field]:'x',human:0}),{level:'easy',[field]:'x'})
  }
  assert.equal(strategyId({level:'easy'}),undefined)
  for(const field of strategyFields)assert.ok(!validResult({...result,mode:'shared',level:undefined,goId:undefined,[field]:cpu.goId}))
})

test('settings, undo, rematch, practice and results keep the exact opponent',()=>{
  const storage=new Map(),prev=globalThis.localStorage
  try{
    globalThis.localStorage={getItem:key=>storage.get(key),setItem:(key,v)=>storage.set(key,v)}
    assert.equal(goRank(lastOpponent('go')),4)
    for(const n of [2,5,10]){
      const cpu=opponent(n)
      rememberOpponent('go',cpu)
      assert.deepEqual(lastOpponent('go'),cpu)
      assert.ok(valid('banbiyori-settings-v1-go',cpu))
      for(const [name,t] of [['cpu',start('go',undefined,cpu)],['coach',startCoach('go',undefined,cpu)],['practice',practice(initial('go'),cpu)]]){
        const restored=unpackGame('banbiyori-'+name+'-v1-go',packGame(localTurn(t,middle)))
        for(const game of [restored,restart(restored),takeBack(restored)])assert.deepEqual(game.cpu,cpu)
        const row=localResult(surrender(restored))
        assert.ok(validResult(row)&&valid('banbiyori-result-v1-'+row.id,row))
        assert.equal(row.goId,cpu.goId)
        const rows=[row,{...row,goId:undefined},{...row,goId:opponent(9).goId}]
        assert.equal(byLevel(rows,strengthKey(cpu),row.mode).played,1)
        assert.equal(byLevel(rows,cpu.level,row.mode).played,1)
      }
    }
  }finally{
    if(prev===undefined)delete globalThis.localStorage
    else globalThis.localStorage=prev
  }
})

test('settings, saves and results from before the levels still load, with the old "Strong" as a retired CPU',()=>{
  for(const [level,n] of [['easy','Lv.1'],['normal','Lv.4'],['hard','旧CPU #1']]){
    const cpu={level,human:0}
    assert.ok(valid('banbiyori-settings-v1-go',cpu))
    const raw=packGame(localTurn(start('go',undefined,cpu),middle))
    assert.ok(!raw.includes('goId'))
    const saved=unpackGame('banbiyori-cpu-v1-go',raw)
    assert.deepEqual(saved.cpu,cpu)
    const row=localResult(surrender(saved))
    assert.equal(strengthName('go',row),n)
    assert.deepEqual(goHistory(new Set([level])),[{level}])
  }
  // The old "Strong" still moves as before and can be met again.
  const old={level:'hard',human:1}
  let game=start('go',undefined,old)
  const d=decide(game.pos,'hard',{random:()=>.5})
  game=localTurn(game,d.move,true)
  assert.deepEqual(unpackGame('banbiyori-cpu-v1-go',packGame(game)).cpu,old)
  assert.deepEqual(restart(game).cpu,old)
  assert.equal(d.method,'goReply')
})

test('a strategy that leaves the ranking keeps its name, category and rematch',()=>{
  const cpu=goAt(5),known=goOrder.filter(id=>id.startsWith('i1-'))
  const ranking=goOrder.map(id=>id===cpu.goId?'i1-3333':id)
  assert.equal(goRank(cpu,ranking,known),null)
  assert.equal(goName(cpu,ranking,known),'旧CPU #'+(known.indexOf(cpu.goId)+1))
  assert.throws(()=>goRank({level:'normal',goId:'i1-3334'},ranking,known))
  const at=goOrder.indexOf(cpu.goId)
  try{
    goOrder[at]='i1-3333'
    assert.ok(isOpponent({...cpu,human:0},'go'))
    assert.match(strengthName('go',cpu),/^旧CPU #\d+$/)
    assert.deepEqual(goHistory(new Set([cpu.goId,'easy'])),[{level:'easy'},cpu])
    assert.ok(decide(initial('go'),cpu.level,cpu).move)
    assert.ok(!isOpponent({level:'normal',goId:'i1-3333',human:0},'go'),'an unpublished ID stays invalid')
  }finally{goOrder[at]=cpu.goId}
})

test('the game plays the same moves as the measured matches',()=>{
  const pos=play(play(initial('go',13),{to:42}),{to:126})
  for(const n of [2,5,8]){
    const cpu=goAt(n),tape=()=>trialRandom('same',0,0)(pos.ply,0)
    const d=decide(pos,cpu.level,{...cpu,random:tape()})
    assert.deepEqual(Object.keys(d).filter(k=>!['move','method','reply'].includes(k)),[])
    assert.deepEqual(d.move,player.decideMove(pos,goOrder[n-1],tape(),{hard:1e9}).move)
  }
})

// The lesson checks every reason and reply again, and once more on restore.
test('whole coached games accept, explain and restore every CPU move on every board',()=>{
  const used=new Set(),key='banbiyori-coach-v1-go'
  const keep=t=>{
    const saved=unpackGame(key,packGame(t))
    assert.deepEqual(saved?.pos,t.pos)
    assert.deepEqual(saved.coach,t.coach)
  }
  function answer(t,random){
    // Short clocks keep the test quick; the choice of move is irrelevant.
    const d=decide(t.pos,t.cpu.level,{...t.cpu,random,time:12})
    used.add(d.method)
    const next=localTurn(t,d.move,true,d.method,d.reply)
    assert.ok(explain(next.coach.note,next.pos).why)
    keep(next)
    return continueCoach(next)
  }
  // Count, take a stone off, play on, count again and agree.
  function conclude(t,random){
    const human=t.cpu.human
    for(const resume of [true,false]){
      while(!t.pos.go.review)t=cpuTurn(t)?answer(t,random):continueCoach(localTurn(t,{control:'pass',to:-1}))
      const stone=t.pos.cells.findIndex(Boolean)
      if(stone>=0){t=continueCoach(localTurn(t,{control:'mark',to:stone}));keep(t)}
      if(resume){
        t=continueCoach(localTurn(t,{control:'resume',to:-1}))
        keep(t)
        assert.ok(cpuTurn(t))
      }
    }
    t=localTurn(t,{control:'accept',to:-1})
    assert.ok(t.pos.outcome&&localResult(t).side===human)
  }
  for(const size of goSizes)for(let n=1;n<=10;n++)for(const human of [0,1]){
    const random=seeded(1000*size+10*n+human+1)
    let t=startCoach('go',size,opponent(n,human))
    // On 9x9 the person plays to the end; larger boards start the counting
    // early, and continue below from a crowded position.
    const last=size===9?200:12
    while(!t.pos.go.review&&t.pos.ply<last){
      if(cpuTurn(t)){t=answer(t,random);continue}
      const view={...t.pos,go:{...t.pos.go,passes:0}}
      t=continueCoach(localTurn(t,goMove(view,2000,{random}).move))
    }
    conclude(t,random)
  }
  for(const method of ['goPool','goShortlist','goTop','goReply','answerPass','noGain'])assert.ok(used.has(method),method)
})

// Two walls with many eyes each leave nothing to gain.
test('on a crowded board of any size every level passes, explains and restores it',()=>{
  for(const size of goSizes){
    const cells=Array.from({length:size*size},(_,i)=>{
      const x=i%size,y=Math.floor(i/size),team=x<size/2?'b':'w'
      return x%2===1&&y%2===0&&Math.abs(x-size/2)>1.5?'':team
    })
    for(let n=1;n<=10;n++)for(const turn of [0,1]){
      const pos={...initial('go',size),cells,turn,ply:cells.filter(Boolean).length+turn}
      const t={...startCoach('go',size,opponent(n,1-turn)),pos,line:undefined}
      const d=decide(pos,t.cpu.level,{...t.cpu,random:seeded(n)})
      const next=localTurn(t,d.move,true,d.method,d.reply)
      assert.ok(explain(next.coach.note,next.pos).why)
      if(n>4)assert.equal(d.method,'noGain','Lv.'+n+' on '+size)
    }
  }
})

test('the explanation fits the old "Strong" and the new search, with and without a reply',()=>{
  const pos=[40,24,56].reduce((p,to)=>play(p,{to}),initial('go'))
  const reply='この手の後にあなたがどう打ち返すかを調べ、得られる利点を比べて選びました。'
  const alone='この手の利点を、ほかの候補と比べて選びました。'
  for(const cpu of [{level:'hard'},goAt(7),goAt(10)]){
    const d=decide(pos,cpu.level,{...cpu,random:seeded(3)})
    assert.equal(d.method,'goReply')
    const say=reply=>explain({before:pos,move:d.move,actor:1,method:d.method,reply},play(pos,d.move)).why
    assert.ok(d.reply)
    assert.deepEqual([say(d.reply),say(undefined)],[reply,alone])
  }
})

test('a slow device stops the worker search before the page gives up',async()=>{
  const self=globalThis.self,{now}=performance,replies=[]
  let reads=0
  const pos=initial('go',19)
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
  assert.equal(replies[0].goId,goAt(10).goId)
  assert.ok(play(pos,replies[0].decision.move))
  // No playout finished, so there is no reply to show.
  assert.equal(replies[0].decision.reply,undefined)
})

test('the worker names its Go strategy and leaves the older replies unchanged',async()=>{
  const self=globalThis.self,replies=[]
  try{
    globalThis.self={postMessage:reply=>replies.push(reply)}
    await import('../lib/cpu/worker.ts')
    const pos=initial('go'),cpu=opponent(5)
    globalThis.self.onmessage({data:{pos,...cpu}})
    globalThis.self.onmessage({data:{pos,level:'easy'}})
    globalThis.self.onmessage({data:{pos,level:'easy',coach:true}})
    assert.equal(replies[0].goId,cpu.goId)
    assert.ok(play(pos,replies[0].decision.move))
    assert.ok(play(pos,replies[1]))
    assert.ok(play(pos,replies[2].move)&&replies[2].method)
  }finally{
    if(self===undefined)delete globalThis.self
    else globalThis.self=self
  }
})
