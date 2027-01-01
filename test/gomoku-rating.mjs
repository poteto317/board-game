import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import test from 'node:test'
import {initial} from '../lib/game.ts'
import {player as chess} from '../scripts/chess/player.mjs'
import {setup} from '../scripts/gomoku/setup.mjs'
import {calibrate,median,readings} from '../scripts/levels/calibrate.mjs'
import {duel} from '../scripts/levels/match.mjs'
import {categories,checkLevels} from '../scripts/levels/plan.mjs'
import {testKey} from '../scripts/levels/rating.mjs'
import {runPilot,runTable} from '../scripts/levels/surveys.mjs'

// The shared rules for rounds, counts and releases are tested with chess.
const levels=['easy','g1-500','g1-1500','normal','g1-3300','g1-3700','hard','g1-6000','g1-7500','g1-9000']

test('fixed positions, categories and distinct opponents are checked',()=>{
  checkLevels(setup,levels)
  assert.deepEqual(levels.map(id=>setup.strength(id).level),categories)
  const swap=(n,id)=>levels.map((x,i)=>i===n-1?id:x)
  for(const bad of [swap(4,'g1-3000'),swap(7,'g1-4900'),swap(2,'g1-1500'),swap(3,'g1-3000'),swap(6,'g1-6001'),swap(8,'g1-5999'),swap(8,'c1-6000'),levels.slice(1)])
    assert.throws(()=>checkLevels(setup,bad))
  const broken=panel=>({...setup,bands:[{...setup.bands[0],panel}]})
  const [{panel}]=setup.bands
  assert.throws(()=>checkLevels(broken([panel[0],...panel.slice(0,7)]),levels),/opponent appears twice/)
  assert.throws(()=>checkLevels(broken(['easy',...panel.slice(1)]),levels))
})

test('the two games never share random numbers',()=>{
  const direct={type:'direct',pair:['easy','normal']}
  assert.notEqual(setup.label,chess.label)
  assert.notEqual(testKey(setup.label,1,direct),testKey(chess.label,1,direct))
})

test('the effort of "Strong" is measured only where time ran out',t=>{
  const rows=[['hard',500,false],['hard',9000,true],['hard',7000,true],['hard',8000,true],['normal',3,false],['normal',99999,true]]
    .map(([id,checks,expired])=>({id,checks,expired}))
  assert.deepEqual(readings(rows,'hard'),[9000,7000,8000])
  assert.equal(median(readings(rows,'hard')),8000)
  // The whole command, with a CPU that stops the clock on every other move.
  const root=mkdtempSync(join(tmpdir(),'gomoku-clock-')),file=join(root,'new/clock.json')
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const player={label:'test',start:initial('gomoku'),decideMove(pos,id,random,limits,record){
    record({id,checks:pos.ply%2?100:10+pos.ply,depth:1,expired:!(pos.ply%2)})
    return {move:{to:pos.cells.indexOf('')}}
  }}
  const log=console.log
  try{
    console.log=()=>{}
    calibrate({player,opponent:'hard',file,enough:rows=>readings(rows,'hard').length>=10,limitsOf:hard=>({hard})})
  }finally{console.log=log}
  const data=JSON.parse(readFileSync(file,'utf8'))
  assert.ok(data.hard.stopped>=10&&data.hard.moves>data.hard.stopped)
  assert.ok(data.limits.hard<100)
  assert.ok(!('normal' in data),'only the CPUs that played are listed')
})

test('a limited clock repeats the same games with the original CPUs',()=>{
  const limits={hard:300}
  assert.deepEqual(duel(setup,'hard','normal','same',0,limits),duel(setup,'hard','normal','same',0,limits))
})

test('surveys count every game once, whatever the concurrency',async()=>{
  const ids=['g1-300','easy'],options={ids,band:1,trials:3}
  const rows=await runPilot(setup,{...options,jobs:1})
  assert.deepEqual(await runPilot(setup,{...options,jobs:2}),rows)
  const {panel}=setup.bands[0]
  for(const {id,points} of rows)assert.deepEqual(points,panel.map((op,i)=>
    [0,1,2].flatMap(n=>duel(setup,id,op,setup.label+'/pilot/1/'+i,n,setup.limits)).reduce((a,b)=>a+b)))
  const levels=['easy','g1-900','g1-2500'],table={levels,round:1,trials:2}
  const games=await runTable(setup,{...table,jobs:1})
  assert.deepEqual(await runTable(setup,{...table,jobs:2}),games)
  assert.deepEqual(games.map(g=>[g.higher,g.lower]),[[2,1],[3,1],[3,2]])
  const key=setup.label+'/table/1/1/3',scores=[0,1].flatMap(n=>duel(setup,levels[2],levels[0],key,n,setup.limits))
  assert.deepEqual(games[1],{higher:3,lower:1,win:scores.filter(s=>s===2).length,draw:scores.filter(s=>s===1).length,loss:scores.filter(s=>s===0).length})
})

test('the published record matches the CPUs in the game',t=>{
  const root=new URL('../',import.meta.url)
  const run=cwd=>spawnSync(process.execPath,['--experimental-strip-types','scripts/gomoku/league.mjs','check'],{cwd,windowsHide:true,encoding:'utf8'})
  const real=run(root)
  assert.equal(real.status,0,real.stderr)
  // The command itself must fail when the shipped ranking is edited.
  const copy=mkdtempSync(join(tmpdir(),'gomoku-levels-'))
  t.after(()=>rmSync(copy,{recursive:true,force:true}))
  for(const name of ['lib','scripts/gomoku','scripts/levels','scripts/replaceFiles.mjs','scripts/reversi/parallel.mjs','scripts/reversi/rating.mjs','package.json'])
    cpSync(new URL(name,root),join(copy,name),{recursive:true})
  cpSync(new URL('node_modules/chess.js',root),join(copy,'node_modules/chess.js'),{recursive:true})
  const order=join(copy,'lib/cpu/gomokuOrder.ts'),text=readFileSync(order,'utf8')
  const [first]=text.match(/g1-\d+/)
  writeFileSync(order,text.replace(first,'g1-1'))
  const bad=run(copy)
  assert.notEqual(bad.status,0)
  assert.match(bad.stderr,/ranking differs/)
})
