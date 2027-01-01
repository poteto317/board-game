import {existsSync,mkdirSync,readFileSync,renameSync,writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {duel} from './match.mjs'
import {makePlan,pilotSetting,planHash} from './plan.mjs'
import {checkRelease,publish,readRelease} from './publication.mjs'
import {newTests,report,testCount} from './rating.mjs'
import {requireLatest,reserveRound} from './rounds.mjs'
import {runNeighbours,runPilot,runRival,runTable} from './surveys.mjs'
import {replay,verify} from './trials.mjs'

const cpu=fileURLToPath(new URL('../../lib/cpu/',import.meta.url))
const read=file=>JSON.parse(readFileSync(file,'utf8'))
function write(file,data){
  writeFileSync(file+'.tmp',JSON.stringify(data)+'\n')
  renameSync(file+'.tmp',file)
}
const jobsOf=value=>Math.max(1,Number(value??Math.max(1,cpus().length-1)))
const percent=x=>(100*x).toFixed(1)+'%'
const line=({type,pair,board},r)=>[r.pass?'OK':'..',(type+(board??'')).padEnd(8),pair.join(' < ').padEnd(20),String(r.trials).padStart(5),
  'gain '+r.delta.toFixed(3),'E '+Math.exp(Math.min(r.minLogE,20)).toExponential(1)+' / '+r.threshold].join('  ')

// Every game with ten levels shares these commands. Its setup names the
// CPUs, common opponents, random keys and worker script.
export async function runLeague(setup,[command,...args]){
  const {game,label}=setup
  const results=fileURLToPath(new URL('../'+game+'/results/',import.meta.url))
  const commands={
    // pilot <work> <trials> <jobs> <band 1-3> <id>...
    async pilot(dir,trials,jobs,band,...ids){
      mkdirSync(dir,{recursive:true})
      const file=join(dir,'pilot.json'),n=Number(trials),{panel}=setup.bands[band-1]
      const setting=pilotSetting(setup)
      const saved=existsSync(file)?read(file):null
      const data=saved?.setting===setting?saved:{setting,rows:[]}
      for(const row of await runPilot(setup,{ids,band:Number(band),trials:n,jobs:jobsOf(jobs)})){
        data.rows=data.rows.filter(r=>r.id!==row.id||r.band!==row.band)
        data.rows.push(row)
      }
      write(file,data)
      for(const r of data.rows.filter(r=>r.band===Number(band)).map(r=>({...r,score:r.points.reduce((a,b)=>a+b)/(4*r.trials*panel.length)})).sort((a,b)=>a.score-b.score))
        console.log(r.id.padEnd(9),percent(r.score).padStart(6),r.points.map(p=>percent(p/(4*r.trials))).join(' '))
    },
    // neighbours <work> <trials> <jobs> <board> <ten ids>
    async neighbours(dir,trials,jobs,board,...levels){
      const file=join(dir,'pilot.json'),data=read(file)
      if(data.setting!==pilotSetting(setup))throw Error('The CPUs changed. Run the pilot games again.')
      for(const row of await runNeighbours(setup,{levels,board:Number(board),trials:Number(trials),jobs:jobsOf(jobs)})){
        data.rows=data.rows.filter(r=>r.board!==row.board||r.pair.join()!==row.pair.join())
        data.rows.push(row)
        console.log(row.board,row.pair.join(' < ').padEnd(20),percent(row.points/(4*row.trials)),row.seconds+'s a game')
      }
      write(file,data)
    },
    // freeze <work> <ten ids>
    freeze(dir,...levels){
      mkdirSync(dir,{recursive:true})
      const plan=JSON.parse(JSON.stringify(makePlan(setup,levels)))
      const round=reserveRound(results,plan),file=join(dir,'round-'+round+'.json')
      if(!existsSync(file))write(file,{round,plan,pilot:read(join(dir,'pilot.json')).rows,tests:newTests(plan)})
      console.log('Round',round,file)
    },
    // verify <work file> <jobs>
    async verify(file,jobs){
      const work=read(file)
      requireLatest(results,work)
      if(planHash(makePlan(setup,work.plan.levels))!==planHash(work.plan))throw Error('The CPUs changed. Freeze a new round.')
      let saved=0
      const all=await verify(setup,work,jobsOf(jobs),(data,i,r)=>{
        if(r.pass)console.log(line(data.tests[i],r))
        if(r.pass||Date.now()-saved>5000){write(file,data);saved=Date.now()}
      })
      write(file,work)
      work.tests.forEach((t,i)=>console.log(line(t,all[i])))
      if(!all.every(r=>r.pass))process.exitCode=1
    },
    status(file){
      const work=read(file)
      for(const t of work.tests)console.log(line(t,report(t,work.round,testCount(work.plan))))
    },
    publish(file){
      publish(setup,read(file),results,cpu)
      commands.check()
    },
    check(){
      const release=readRelease(setup,results,cpu)
      checkRelease(setup,release).forEach(r=>console.log(line(r,r)))
    },
    // replay <number of a comparison, from 1> <jobs>
    async replay(number,jobs){
      const {evidence}=readRelease(setup,results,cpu),test=evidence.tests[number-1]
      console.log('Reproduced',await replay(setup,evidence,number-1,jobsOf(jobs)),'trials of',test.type,test.pair.join(' < '))
    },
    // table <pairs of games> <jobs>: every pair, for reference only
    async table(trials,jobs){
      const {evidence:{round,plan:{levels}}}=readRelease(setup,results,cpu),pairs=Number(trials)
      const games=await runTable(setup,{levels,round,trials:pairs,jobs:jobsOf(jobs)})
      writeFileSync(join(results,'table.json'),JSON.stringify({round,levels,pairs,games},null,1)+'\n')
    },
    // rival <pairs of games> <jobs>: one level against a retired CPU
    async rival(trials,jobs){
      const {evidence:{round,plan:{levels}}}=readRelease(setup,results,cpu),pairs=Number(trials)
      const games=await runRival(setup,{levels,round,trials:pairs,jobs:jobsOf(jobs)})
      console.log(games)
      writeFileSync(join(results,'rival.json'),JSON.stringify({round,...setup.rival,pairs,games},null,1)+'\n')
    },
    // clock <pairs of games>: Levels 8-10 against Level 7 with real clocks
    clock(trials){
      const {evidence:{round,plan:{levels}}}=readRelease(setup,results,cpu),games=[]
      for(const level of [8,9,10])for(let n=0;n<Number(trials);n++){
        const score=duel(setup,levels[level-1],levels[6],label+'/clock-match/'+level,n)
        games.push({level,score})
        console.log(level,score)
      }
      writeFileSync(join(results,'clock-games.json'),JSON.stringify({round,
        env:{node:process.version,arch:process.arch,cpu:cpus()[0].model},games},null,1)+'\n')
    }
  }
  if(!Object.hasOwn(commands,command??''))throw Error('Use one of: '+Object.keys(commands).join(', '))
  await commands[command](...args)
}
