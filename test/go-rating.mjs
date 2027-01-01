import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {initial,play} from '../lib/game.ts'
import {setup as chess} from '../scripts/chess/setup.mjs'
import {setup as gomoku} from '../scripts/gomoku/setup.mjs'
import {player} from '../scripts/go/player.mjs'
import {deadStones,settle} from '../scripts/go/referee.mjs'
import {setup} from '../scripts/go/setup.mjs'
import {duel} from '../scripts/levels/match.mjs'
import {categories,checkLevels,makePlan,pilotSetting,planHash} from '../scripts/levels/plan.mjs'
import {certify,drawOpponent,newTests,observe,report,taskOf,testCount,testKey,thresholdOf} from '../scripts/levels/rating.mjs'
import {runNeighbours,runRival} from '../scripts/levels/surveys.mjs'
import {verify} from '../scripts/levels/trials.mjs'
import {diagram} from './go-positions.mjs'

const levels=['easy','i1-500','i1-1500','normal','i1-3300','i1-3700','i1-6100','i1-7000','i1-7500','i1-9000']
const quick={...setup,fingerprint:()=>'test'}
const plan=makePlan(quick,levels)

test('fixed positions, retired CPUs, categories and opponents are checked',()=>{
  checkLevels(setup,levels)
  assert.deepEqual(levels.map(id=>setup.strength(id).level),categories)
  const swap=(n,id)=>levels.map((x,i)=>i===n-1?id:x)
  for(const bad of [swap(4,'i1-3000'),swap(7,'hard'),swap(10,'hard'),swap(2,'i1-1500'),swap(6,'i1-6001'),swap(8,'i1-5999'),levels.slice(1)])
    assert.throws(()=>checkLevels(setup,bad))
  // The other games still need the original "Strong" at Level 7.
  const own=['easy','c1-500','c1-1500','normal','c1-3300','c1-3700','c1-5100','c1-6000','c1-6500','c1-9000']
  assert.throws(()=>checkLevels(chess,own),/Level 7 must stay hard/)
})

test('thirty-eight comparisons cover every board, with keys and a threshold of their own',()=>{
  const tests=newTests(plan)
  assert.equal(tests.length,38)
  assert.equal(testCount(plan),38)
  assert.equal(thresholdOf(1,38),1520)
  for(const [board,count] of [[undefined,20],[13,9],[19,9]])assert.equal(tests.filter(t=>t.board===board).length,count)
  const keys=tests.map(t=>testKey(setup.label,1,t))
  assert.equal(new Set(keys).size,38)
  const last=tests.at(-1)
  assert.equal(testKey(setup.label,1,last),'go-57/1/direct/i1-7500/i1-9000/19')
  assert.deepEqual([taskOf(setup.label,last,1,plan,4,2).board,taskOf(setup.label,tests[9],1,plan,4,2).board],[19,undefined])
  // Chess and gomoku keep their twenty comparisons and keys.
  for(const other of [chess,gomoku]){
    const old={levels,bands:other.bands}
    assert.equal(testCount(old),20)
    assert.equal(testKey(other.label,2,newTests(old)[9]),other.label+'/2/direct/easy/i1-500')
  }
})

test('a record with a missing or exchanged board is refused',()=>{
  const tests=newTests(plan)
  for(const t of tests){
    const key=testKey(setup.label,1,t)
    for(let n=0;!report(t,1,38).pass;n++)observe(t,t.type==='direct'?[2,n%3?2:0]:[drawOpponent(key,n,8),[0,0],[2,n%2*2]])
  }
  const data={round:1,plan,tests},results=certify(setup.label,data)
  assert.deepEqual(results.map(r=>r.threshold),Array(38).fill(1520))
  assert.equal(results.at(-1).board,19)
  const broken=change=>{const copy=structuredClone(data);change(copy.tests);assert.throws(()=>certify(setup.label,copy),assert.AssertionError)}
  broken(t=>t.pop())
  broken(t=>{t[20].board=19;t[29].board=13})
  broken(t=>{[t[21],t[30]]=[t[30],t[21]]})
  broken(t=>{delete t[22].board})
})

test('a comparison continues until it reaches the higher threshold',async()=>{
  const work={round:1,plan,tests:[{...newTests(plan)[9],pair:['easy','i1-4000']}]}
  const [r]=await verify(setup,work,3,()=>{})
  assert.ok(r.pass&&r.minLogE>=Math.log(1520))
  assert.equal(r.threshold,1520)
})

test('the plan and the pilot games depend on boards, playout rates and the referee',()=>{
  const base=planHash(plan),pilot=pilotSetting(quick)
  for(const extra of [{boards:[9,13]},{boardRate:{9:1,13:.5,19:.3}},{referee:{playouts:200}}]){
    const other={...quick,extra:{...setup.extra,...extra}}
    assert.notEqual(planHash(makePlan(other,levels)),base)
    assert.notEqual(pilotSetting(other),pilot)
  }
})

test('the referee finds dead stones, keeps living and shared ones, and repeats itself',()=>{
  const ended=pos=>play(play(pos,{control:'pass',to:-1}),{control:'pass',to:-1})
  const board=diagram(['.X.XO.O..','XXXXOOOOO','.X.XO.OX.','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','XO.XO.O.O','XXXXOOOOO','.X.XO.O.O'])
  assert.deepEqual(deadStones(board),[25,55])
  assert.deepEqual(deadStones({...board,turn:0}),deadStones(board))
  const done=settle(ended(board))
  assert.deepEqual([...done.go.review.dead].sort((a,b)=>a-b),[25,55])
  // Both sides have about the same, so the points for moving second decide.
  assert.equal(done.outcome.winner,1)
  const empty=settle(ended(initial('go')))
  assert.equal(empty.outcome.winner,1)
})

test('games go on after a pass, end after two, and do not depend on the caller',()=>{
  const seen=[]
  const limits={hard:1e9},record=r=>seen.push(r)
  const a=duel(setup,'hard','normal','same',0,limits,record)
  assert.deepEqual(duel(player,'hard','normal','same',0,limits),a)
  assert.ok(a.every(s=>s===0||s===2))
  assert.ok(seen.length>50&&seen.every(r=>!r.expired),'"Strong" never runs out of time')
  // Each board size plays a game of its own.
  const plies=[9,13].map(board=>{const list=[];duel(player,'normal','easy','same',0,limits,r=>list.push(r.ply),board);return Math.max(...list)})
  assert.ok(plies[1]>plies[0]+20)
})

test('only games with a real clock limit the time of the new CPUs',()=>{
  const {now}=performance,pos=play(play(initial('go'),{to:40}),{to:20})
  let reads=0
  try{
    performance.now=()=>{reads++;return 3000*reads}
    const free=player.decideMove(pos,'i1-3000',()=>.5,{hard:1e9})
    assert.equal(reads,0)
    const timed=player.decideMove(pos,'i1-3000',()=>.5,undefined)
    assert.ok(reads>0)
    assert.deepEqual([free.playouts,timed.playouts],[30,0])
  }finally{performance.now=now}
})

test('board surveys count every game once, whatever the concurrency',async()=>{
  const ids=['easy','i1-900','i1-2500'],points=rows=>rows.map(({seconds,...r})=>{assert.ok(seconds>=0);return r})
  const rows=points(await runNeighbours(setup,{levels:ids,board:13,trials:2,jobs:1}))
  assert.deepEqual(points(await runNeighbours(setup,{levels:ids,board:13,trials:2,jobs:2})),rows)
  const score=[0,1].flatMap(n=>duel(setup,ids[1],ids[0],'go-57/neighbours/13/i1-900/easy',n,setup.limits,undefined,13))
  assert.deepEqual(rows[0],{board:13,pair:['easy','i1-900'],trials:2,points:score.reduce((a,b)=>a+b)})
  const small={...setup,extra:{boards:[9,13]},rival:{level:2,id:'easy'}}
  const games=await runRival(small,{levels:ids,round:1,trials:2,jobs:1})
  assert.deepEqual(await runRival(small,{levels:ids,round:1,trials:2,jobs:2}),games)
  assert.deepEqual(games.map(g=>[g.board,g.win+g.draw+g.loss]),[[9,4],[13,4]])
})

test('the published record matches the CPUs in the game',t=>{
  const root=new URL('../',import.meta.url)
  const run=cwd=>spawnSync(process.execPath,['--experimental-strip-types','scripts/go/league.mjs','check'],{cwd,windowsHide:true,encoding:'utf8'})
  const real=run(root)
  assert.equal(real.status,0,real.stderr)
  // The command itself must fail when the shipped files are edited.
  const copy=mkdtempSync(join(tmpdir(),'go-levels-'))
  t.after(()=>rmSync(copy,{recursive:true,force:true}))
  for(const name of ['lib','scripts/go','scripts/levels','scripts/replaceFiles.mjs','scripts/reversi/parallel.mjs','scripts/reversi/rating.mjs','package.json'])
    cpSync(new URL(name,root),join(copy,name),{recursive:true})
  cpSync(new URL('node_modules/chess.js',root),join(copy,'node_modules/chess.js'),{recursive:true})
  const refuse=(name,change,message)=>{
    const file=join(copy,'lib/cpu',name),text=readFileSync(file,'utf8')
    writeFileSync(file,change(text))
    const bad=run(copy)
    writeFileSync(file,text)
    assert.notEqual(bad.status,0)
    assert.match(bad.stderr,message)
  }
  refuse('goOrder.ts',text=>text.replace(text.match(/i1-\d+/)[0],'i1-1'),/ranking differs/)
  refuse('goCatalog.json',text=>JSON.stringify(JSON.parse(text).filter(id=>id!=='hard')),/must lead the catalog/)
})
