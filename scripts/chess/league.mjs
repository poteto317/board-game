import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {parallel} from '../reversi/parallel.mjs'
import {duel} from './match.mjs'
import {bands,limits,makePlan,pilotSetting,planHash} from './plan.mjs'
import {checkRelease,publish,readRelease} from './publication.mjs'
import {newTests,report} from './rating.mjs'
import {requireLatest,reserveRound} from './rounds.mjs'
import {replay,script,verify} from './trials.mjs'

const [command,...args]=process.argv.slice(2)
const results=fileURLToPath(new URL('./results/',import.meta.url))
const cpu=fileURLToPath(new URL('../../lib/cpu/',import.meta.url))
const read=file=>JSON.parse(readFileSync(file,'utf8'))
function write(file,data){
  writeFileSync(file+'.tmp',JSON.stringify(data)+'\n')
  renameSync(file+'.tmp',file)
}
const jobsOf=value=>Math.max(1,Number(value??Math.max(1,cpus().length-1)))
const percent=x=>(100*x).toFixed(1)+'%'
const line=({type,pair},r)=>[r.pass?'OK':'..',type.padEnd(6),pair.join(' < ').padEnd(20),String(r.trials).padStart(5),
  'gain '+r.delta.toFixed(3),'E '+Math.exp(Math.min(r.minLogE,20)).toExponential(1)+' / '+r.threshold].join('  ')

const commands={
  // pilot <work> <trials> <jobs> <band 1-3> <id>...
  async pilot(dir,trials,jobs,band,...ids){
    mkdirSync(dir,{recursive:true})
    const file=join(dir,'pilot.json'),n=Number(trials),{panel}=bands[band-1]
    const setting=pilotSetting()
    const saved=existsSync(file)?read(file):null
    const data=saved?.setting===setting?saved:{setting,rows:[]}
    const tasks=[]
    for(const id of ids)panel.forEach((op,i)=>{
      for(let from=0;from<n;from+=2)tasks.push({type:'direct',pair:[id,op],key:'chess-55/pilot/'+band+'/'+i,limits,from,count:Math.min(2,n-from)})
    })
    const sums=new Map(ids.map(id=>[id,panel.map(()=>0)]))
    await parallel(tasks,jobsOf(jobs),(rows,i)=>{
      const {pair}=tasks[i]
      sums.get(pair[0])[panel.indexOf(pair[1])]+=rows.flat().reduce((a,b)=>a+b,0)
    },script)
    for(const [id,points] of sums){
      data.rows=data.rows.filter(r=>r.id!==id||r.band!==Number(band))
      data.rows.push({band:Number(band),id,trials:n,points})
    }
    write(file,data)
    for(const r of data.rows.filter(r=>r.band===Number(band)).map(r=>({...r,score:r.points.reduce((a,b)=>a+b)/(4*r.trials*panel.length)})).sort((a,b)=>a.score-b.score))
      console.log(r.id.padEnd(9),percent(r.score).padStart(6),r.points.map(p=>percent(p/(4*r.trials))).join(' '))
  },
  // freeze <work> <ten ids>
  freeze(dir,...levels){
    mkdirSync(dir,{recursive:true})
    const plan=JSON.parse(JSON.stringify(makePlan(levels)))
    const round=reserveRound(results,plan),file=join(dir,'round-'+round+'.json')
    if(!existsSync(file))write(file,{round,plan,pilot:read(join(dir,'pilot.json')).rows,tests:newTests(plan)})
    console.log('Round',round,file)
  },
  // verify <work file> <jobs>
  async verify(file,jobs){
    const work=read(file)
    requireLatest(results,work)
    if(planHash(makePlan(work.plan.levels))!==planHash(work.plan))throw Error('The CPUs changed. Freeze a new round.')
    let saved=0
    const all=await verify(work,jobsOf(jobs),(data,i,r)=>{
      if(r.pass)console.log(line(data.tests[i],r))
      if(r.pass||Date.now()-saved>5000){write(file,data);saved=Date.now()}
    })
    write(file,work)
    work.tests.forEach((t,i)=>console.log(line(t,all[i])))
    if(!all.every(r=>r.pass))process.exitCode=1
  },
  status(file){
    const work=read(file)
    for(const t of work.tests)console.log(line(t,report(t,work.round)))
  },
  publish(file){
    publish(read(file),results,cpu)
    commands.check()
  },
  check(){
    const release=readRelease(results,cpu)
    checkRelease(release).forEach(r=>console.log(line(r,r)))
  },
  // replay <comparison number, 1-20> <jobs>
  async replay(number,jobs){
    const {evidence}=readRelease(results,cpu),test=evidence.tests[number-1]
    console.log('Reproduced',await replay(evidence,number-1,jobsOf(jobs)),'trials of',test.type,test.pair.join(' < '))
  },
  // table <pairs of games> <jobs>: every pair, for reference only
  async table(trials,jobs){
    const {evidence:{round,plan:{levels}}}=readRelease(results,cpu),tasks=[]
    for(let a=0;a<10;a++)for(let b=a+1;b<10;b++)for(let n=0;n<Number(trials);n++)
      tasks.push({type:'direct',pair:[levels[b],levels[a]],key:'chess-55/table/'+round+'/'+(a+1)+'/'+(b+1),limits,from:n,count:1,a,b})
    const rows=levels.map(()=>levels.map(()=>null))
    await parallel(tasks,jobsOf(jobs),(answer,i)=>{
      const {a,b}=tasks[i],cell=rows[b][a]??={win:0,draw:0,loss:0}
      for(const score of answer.flat())cell[['loss','draw','win'][score]]++
    },script)
    writeFileSync(join(results,'table.json'),JSON.stringify({round,levels,pairs:Number(trials),
      games:rows.flatMap((row,b)=>row.flatMap((c,a)=>c?[{higher:b+1,lower:a+1,...c}]:[]))},null,1)+'\n')
  },
  // clock <pairs of games>: Levels 8-10 against "Strong" with real clocks
  clock(trials){
    const {evidence:{round,plan:{levels}}}=readRelease(results,cpu),games=[]
    for(const level of [8,9,10])for(let n=0;n<Number(trials);n++){
      const score=duel(levels[level-1],'hard','chess-55/clock-match/'+level,n)
      games.push({level,score})
      console.log(level,score)
    }
    writeFileSync(join(results,'clock-games.json'),JSON.stringify({round,
      env:{node:process.version,arch:process.arch,cpu:cpus()[0].model},games},null,1)+'\n')
  }
}
if(!commands[command])throw Error('Use one of: '+Object.keys(commands).join(', '))
await commands[command](...args)
