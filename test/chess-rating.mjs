import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {initial} from '../lib/game.ts'
import {profileStrength} from '../lib/cpu/chessProfile.ts'
import {setup} from '../scripts/chess/setup.mjs'
import {trialRandom} from '../scripts/levels/match.mjs'
import {categories,checkLevels} from '../scripts/levels/plan.mjs'
import {checkRelease,nextCatalog,publish,readRelease} from '../scripts/levels/publication.mjs'
import {certify,drawOpponent,maxTrials,newTests,observe,report,testKey,thresholdOf} from '../scripts/levels/rating.mjs'
import {readRounds,requireLatest,reserveRound} from '../scripts/levels/rounds.mjs'
import {replay,verify} from '../scripts/levels/trials.mjs'

const levels=['easy','c1-500','c1-1500','normal','c1-3300','c1-3700','hard','c1-5000','c1-6500','c1-9000']
const {bands,decideMove,label,limits}=setup
const makePlan=(ids=levels,extra={})=>({levels:ids,bands,limits,interval:1000,stages:[],behaviour:'test',...extra})
const direct=(won,lost,drawn=0)=>{
  const vs=[Array(9).fill(0)]
  vs[0][8]=won;vs[0][0]=lost;vs[0][4]=drawn
  return {type:'direct',pair:['a','b'],vs}
}
// Fill every comparison with clear wins, using the scheduled opponents.
function finished(plan=makePlan(),round=1){
  const tests=newTests(plan)
  for(const t of tests){
    const key=testKey(label,round,t)
    for(let n=0;!report(t,round).pass;n++)
      observe(t,t.type==='direct'?[2,n%3?2:0]:[drawOpponent(key,n,8),[0,1],[2,n%2]])
  }
  return {round,plan,pilot:[],tests}
}
function folder(t){
  const root=mkdtempSync(join(tmpdir(),'chess-levels-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  return root
}

test('the sequential test matches a calculation by hand and uses all of its conditions',()=>{
  const stakes=[1/64,1/32,1/16,1/8,1/4,1/2,3/4,15/16]
  const expected=stakes.reduce((s,x)=>s+(1+x)**20*(1-x)**3,0)/8
  const r=report(direct(20,3,5),1)
  assert.ok(Math.abs(Math.exp(r.logE)/expected-1)<1e-9)
  assert.equal(r.trials,28)
  assert.ok(Math.abs(r.delta-17/28)<1e-12)
  assert.deepEqual([1,2,3].map(n=>thresholdOf(n)),[800,1600,3200])
  assert.equal(r.pass,expected>=800)
  assert.ok(!report(direct(3,20),1).pass)
  assert.ok(!report(direct(4,0),1).pass)
  // The same counts can pass in one round and fail in a stricter one.
  let wins=0
  while(!report(direct(wins,0),1).pass)wins++
  assert.ok(!report(direct(wins,0),4).pass)
  assert.ok(!report(direct(maxTrials.direct+1,0),1).pass,'more trials than allowed')
})

test('a gain against a single opponent or a missing opponent is not enough',()=>{
  const [panel]=newTests(makePlan())
  const fill=gains=>({...panel,vs:gains.map(k=>{
    const bins=Array(81).fill(0)
    bins[9*0+8]=k
    bins[9*4+4]=20
    return bins
  })})
  assert.ok(report(fill([9,9,9,9,9,9,9,9]),1).pass)
  const one=report(fill([200,0,0,0,0,0,0,0]),1)
  assert.ok(one.logE>=Math.log(one.threshold)&&!one.pass)
  const missing=fill([9,9,9,9,9,9,9,9])
  missing.vs[3].fill(0)
  assert.ok(!report(missing,1).pass)
})

test('there are twenty comparisons, all required, with the scheduled opponents',()=>{
  const data=finished(),results=certify(label,data)
  assert.equal(results.length,20)
  assert.deepEqual(data.tests.slice(-2).map(t=>t.pair),[['hard','c1-6500'],['hard','c1-9000']])
  assert.deepEqual(data.tests.slice(0,9).map(t=>t.band),[0,0,0,1,1,1,2,2,2])
  const broken=change=>{const copy=structuredClone(data);change(copy);assert.throws(()=>certify(label,copy),assert.AssertionError)}
  broken(d=>d.tests.pop())
  broken(d=>[d.tests[0],d.tests[1]]=[d.tests[1],d.tests[0]])
  broken(d=>d.tests[12].vs[0].fill(0))
  broken(d=>{d.tests[4].pair=['normal','c1-3400']})
  broken(d=>{d.tests[2].vs[0][3]=-1})
  // Moving trials between opponents keeps every total but not the schedule.
  broken(d=>{const {vs}=d.tests[0],i=vs[0].findIndex(Boolean);vs[0][i]--;vs[1][i]++})
})

test('fixed positions, categories and distinct opponents are checked',()=>{
  checkLevels(setup,levels)
  assert.deepEqual(levels.map(id=>profileStrength(id).level),categories)
  const swap=(n,id)=>levels.map((x,i)=>i===n-1?id:x)
  for(const bad of [swap(4,'c1-3000'),swap(7,'c1-4900'),swap(2,'c1-1500'),swap(3,'c1-3000'),swap(6,'c1-5001'),swap(8,'c1-4999'),levels.slice(1)])
    assert.throws(()=>checkLevels(setup,bad))
  const {panel}=bands[1],kept=panel[2]
  try{
    panel[2]=panel[1]
    assert.throws(()=>checkLevels(setup,levels),/opponent appears twice/)
  }finally{panel[2]=kept}
})

test('random streams of neighbouring moves, colours and trials never overlap',()=>{
  const seen=new Set()
  for(const index of [0,1,2])for(const seat of [0,1])for(const ply of [0,1,2])for(const role of [0,1]){
    const next=trialRandom('key',index,seat)(ply,role)
    for(let i=0;i<200;i++){
      const value=next()
      assert.ok(value>=0&&value<1)
      seen.add(value)
    }
  }
  assert.ok(seen.size>3*2*3*2*200-5)
  // A long search does not shift the numbers of the next move.
  const tape=trialRandom('key',5,1),long=tape(8,0)
  for(let i=0;i<500;i++)long()
  assert.equal(tape(9,1)(),trialRandom('key',5,1)(9,1)())
})

test('a round belongs to one plan; any other plan needs the next, stricter round',t=>{
  const dir=folder(t),first=makePlan()
  assert.equal(reserveRound(dir,first),1)
  assert.equal(reserveRound(dir,structuredClone(first)),1)
  // The same IDs mean something else after a change to the stage table.
  const second=makePlan(levels,{stages:[{depth:3}]})
  assert.equal(reserveRound(dir,second),2)
  assert.throws(()=>reserveRound(dir,first),/replaced/)
  assert.throws(()=>requireLatest(dir,{round:1,plan:first}))
  assert.throws(()=>requireLatest(dir,{round:2,plan:first}))
  requireLatest(dir,{round:2,plan:second})
  assert.deepEqual(readRounds(dir).map(r=>r.round),[1,2])
  writeFileSync(join(dir,'rounds.lock'),'')
  assert.throws(()=>reserveRound(dir,makePlan(levels,{behaviour:'other'})),/Another command/)
  assert.equal(readRounds(dir).length,2)
})

test('counts do not depend on concurrency or interruptions, and replay notices a changed record',async()=>{
  const quick=()=>{
    const work={round:1,plan:makePlan(),tests:newTests(makePlan())}
    work.tests=[{...work.tests[0],pair:['c1-0','c1-3000']},{...work.tests[9],pair:['c1-0','c1-3000']}]
    return work
  }
  const one=quick(),two=quick()
  await verify(setup,one,1,()=>{})
  // Stop after a few commits, then continue from the saved copy.
  let saved,commits=0
  await assert.rejects(verify(setup,two,3,data=>{
    saved=JSON.stringify(data)
    if(++commits===3)throw Error('stopped')
  }),/stopped/)
  const resumed=JSON.parse(saved)
  await verify(setup,resumed,2,()=>{})
  assert.deepEqual(resumed.tests,one.tests)
  assert.ok(one.tests.every(t=>report(t,1).pass))
  for(const i of [0,1])assert.equal(await replay(setup,one,i,2),report(one.tests[i],1).trials)
  const {vs}=one.tests[1],i=vs[0].findIndex(Boolean)
  vs[0][i]--;vs[0][(i+1)%9]++
  await assert.rejects(replay(setup,one,1,2),/do not reproduce/)
})

test('a comparison stops at its limit without passing',async()=>{
  const limit=maxTrials.direct
  try{
    maxTrials.direct=6
    const work={round:1,plan:makePlan(),tests:[{...newTests(makePlan())[9],pair:['c1-500','c1-500']}]}
    const [r]=await verify(setup,work,2,()=>{})
    assert.equal(r.trials,6)
    assert.ok(!r.pass)
  }finally{maxTrials.direct=limit}
})

function release(t){
  const root=folder(t),results=join(root,'results'),cpu=join(root,'cpu')
  mkdirSync(results);mkdirSync(cpu)
  writeFileSync(join(cpu,'chessCatalog.json'),'["c1-77"]\n')
  const data=finished()
  reserveRound(results,data.plan)
  return {results,cpu,data,current:(_,ids)=>makePlan(ids)}
}
test('a release is accepted only while the game, the record and its hash all agree',t=>{
  const {results,cpu,data,current}=release(t)
  const files=()=>[results,cpu].map(d=>readdirSync(d).map(n=>n+readFileSync(join(d,n),'utf8')))
  const untouched=files()
  assert.throws(()=>publish(setup,data,results,cpu,undefined,(_,ids)=>makePlan(ids,{behaviour:'changed'})),/CPUs changed/)
  assert.deepEqual(files(),untouched)
  publish(setup,data,results,cpu,undefined,current)
  const good=readRelease(setup,results,cpu)
  assert.equal(checkRelease(setup,good,current).length,20)
  assert.deepEqual(good.catalog,['c1-77',...levels.filter(id=>id.startsWith('c1-'))])
  assert.deepEqual(nextCatalog(setup,good.catalog,levels),good.catalog)
  // A later prefix must be taught to the profile before it can be released.
  assert.throws(()=>nextCatalog(setup,[],['easy','c2-1']))
  assert.throws(()=>decideMove(initial('chess'),'c2-1',()=>.5))
  const refuse=(change,now=current)=>{const r=structuredClone(good);change(r);assert.throws(()=>checkRelease(setup,r,now),assert.AssertionError)}
  refuse(r=>{r.order=r.order.replace('c1-500','c1-501')})
  refuse(r=>{r.catalog.pop()})
  refuse(r=>{r.csv=r.csv.replace('c1-500','c1-501')})
  refuse(r=>{r.rounds[0].id='x'})
  refuse(()=>{},(_,ids)=>makePlan(ids,{behaviour:'changed'}))
  // Extra wins still pass the statistics, but not the published hash.
  refuse(r=>{r.evidence.tests[10].vs[0][8]+=5;r.source=r.source.replace('"round": 1','"round":  1')})
})

test('an interrupted release is noticed and can be repeated from its backups',t=>{
  const {results,cpu,data,current}=release(t)
  publish(setup,data,results,cpu,undefined,current)
  const names=['levels.csv','chessCatalog.json','chessOrder.ts','rounds.json','evidence.json']
  const place=name=>join(name.startsWith('chess')?cpu:results,name)
  const before=names.map(n=>readFileSync(place(n),'utf8'))
  const next=finished(makePlan(levels.map(id=>id==='c1-500'?'c1-600':id)),2)
  assert.equal(reserveRound(results,next.plan),2)
  const rounds=readFileSync(place('rounds.json'),'utf8')
  // A reservation and a release exclude each other.
  writeFileSync(join(results,'rounds.lock'),'')
  assert.throws(()=>publish(setup,next,results,cpu),/Another command/)
  rmSync(join(results,'rounds.lock'))
  assert.throws(()=>publish(setup,next,results,cpu,()=>reserveRound(results,makePlan(levels,{behaviour:'third'})),current),/Another command/)
  assert.equal(readRounds(results).length,2)
  // An ordinary failure restores every file.
  let calls=0
  assert.throws(()=>publish(setup,next,results,cpu,(a,b)=>{if(++calls===4)throw Error('disk');renameSync(a,b)},current),/disk/)
  assert.deepEqual(names.map(n=>readFileSync(place(n),'utf8')),before.map((s,i)=>names[i]==='rounds.json'?rounds:s))
  assert.deepEqual(readdirSync(results).sort(),['evidence.json','levels.csv','rounds.json'])
  // Killing the process leaves a mixture and the folder with all backups.
  for(const file of [0,2,3]){
    const copy=folder(t)
    cpSync(results,join(copy,'results'),{recursive:true});cpSync(cpu,join(copy,'cpu'),{recursive:true})
    const code=`import {publish} from ${JSON.stringify(new URL('../scripts/levels/publication.mjs',import.meta.url).href)}
      import {setup} from ${JSON.stringify(new URL('../scripts/chess/setup.mjs',import.meta.url).href)}
      import {readFileSync,renameSync} from 'node:fs'
      let n=0
      const evidence=JSON.parse(readFileSync(0,'utf8'))
      publish(setup,evidence,process.argv[1],process.argv[2],(a,b)=>{if(n++===${file+1})process.kill(process.pid,'SIGKILL');renameSync(a,b)},()=>evidence.plan)`
    const run=spawnSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',code,join(copy,'results'),join(copy,'cpu')],
      {input:JSON.stringify(next),windowsHide:true})
    assert.notEqual(run.status,0)
    const backup=readdirSync(join(copy,'results')).find(n=>n.startsWith('.publish-'))
    assert.ok(backup,String(run.stderr))
    assert.throws(()=>checkRelease(setup,readRelease(setup,join(copy,'results'),join(copy,'cpu')),current),undefined,'after file '+file)
    for(const name of names)renameSync(join(copy,'results',backup,name+'.old'),join(copy,name.startsWith('chess')?'cpu':'results',name))
    rmSync(join(copy,'results',backup),{recursive:true})
    rmSync(join(copy,'results','rounds.lock'))
    publish(setup,next,join(copy,'results'),join(copy,'cpu'),undefined,current)
    checkRelease(setup,readRelease(setup,join(copy,'results'),join(copy,'cpu')),current)
  }
})

test('the published record matches the CPUs in the game',t=>{
  const root=new URL('../',import.meta.url)
  const run=(cwd)=>spawnSync(process.execPath,['--experimental-strip-types','scripts/chess/league.mjs','check'],{cwd,windowsHide:true,encoding:'utf8'})
  const real=run(root)
  assert.equal(real.status,0,real.stderr)
  // The command itself must fail when the shipped ranking is edited.
  const copy=folder(t)
  // Only these two Reversi modules are shared; its records are not needed.
  for(const path of ['lib','scripts/chess','scripts/levels','scripts/replaceFiles.mjs','scripts/reversi/parallel.mjs','scripts/reversi/rating.mjs','package.json'])
    cpSync(new URL(path,root),join(copy,path),{recursive:true})
  cpSync(new URL('node_modules/chess.js',root),join(copy,'node_modules/chess.js'),{recursive:true})
  const order=join(copy,'lib/cpu/chessOrder.ts'),text=readFileSync(order,'utf8')
  const [first]=text.match(/c1-\d+/)
  writeFileSync(order,text.replace(first,'c1-1'))
  const bad=run(copy)
  assert.notEqual(bad.status,0)
  assert.match(bad.stderr,/ranking differs/)
})
