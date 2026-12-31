import {writeFileSync,readFileSync,renameSync,existsSync,mkdirSync,statSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {setPriority,constants} from 'node:os'
import {pilotPlan,measurements} from './pilot.mjs'
import {collectPilot,propose} from './runPilot.mjs'
import {parallel} from './parallel.mjs'
import {report} from './rating.mjs'
import {directTasks,directResults} from './direct.mjs'
import {publication,checkCatalog,checkMatchups,verifyDirect} from './publication.mjs'
import {writeRelease} from './releaseFiles.mjs'
import {clearProposal,requireProposal,reserve,withLedger} from './attempts.mjs'
import {continuePublished,standings,validateLadder} from './confirmation.mjs'
import {replay,verifyLadder} from './trials.mjs'

const op=process.argv[2]
const where=resolve(process.argv[3]??'work/reversi')
const jobs=Number(process.argv[4]??4)
const results=fileURLToPath(new URL('./results',import.meta.url))
const path=(file,dir=where)=>resolve(dir,file+'.json')
const read=(file,dir)=>JSON.parse(readFileSync(path(file,dir),'utf8'))
function write(file,text){
  writeFileSync(file+'.tmp',text)
  renameSync(file+'.tmp',file)
}
function save(file,data,dir=where){
  mkdirSync(dir,{recursive:true})
  write(path(file,dir),JSON.stringify(data)+'\n')
}

const base=read('evidence',results)
function readEvidence(){
  const data=read('evidence')
  continuePublished(data,base)
  if(op!=='freeze'&&(data.plan.round>base.plan.round||op==='publish'))requireProposal(data,base)
  return data
}

function summary(data){
  console.log(standings(data))
  data.edges.forEach((edge,i)=>{
    const r=report(edge)
    if(!r.pass)console.log(i+2,edge.pair.join('/'),r.trials,'conditional gap',r.delta.toFixed(5),
      'minimum log E',r.minLogE.toFixed(3))
  })
}

function updateLedger(fn){
  withLedger(()=>{
    assert.deepEqual(read('evidence',results),base,'Published round changed. Retry the command.')
    fn()
  })
}

function freeze(){
  const previous=existsSync(path('evidence'))?readEvidence():null
  const packet=reserve(base,previous,read('pilot'),read('chosen'))
  if(previous&&packet!==previous)save('attempt-'+previous.plan.round,previous)
  save('evidence',packet)
  console.log('Frozen round',packet.plan.round,packet.plan.order)
}

async function pilot(){
  const work=existsSync(path('pilot-parts'))?read('pilot-parts'):{config:pilotPlan,parts:{}}
  const measured=await collectPilot(jobs,work,(data,n,total)=>{
    if(n%10===0||n===total){
      save('pilot-parts',data)
      console.log(new Date().toISOString(),'pilot',n,'/',total)
    }
  })
  save('pilot',measured)
  console.log('New pilot games:',measurements(measured.pilot.slice(1)))
}

async function verify(data){
  const max=Number(process.argv[5]??65536)
  let last=0
  await verifyLadder(data,jobs,max,(packet,i,r)=>{
    if(!r.pass&&Date.now()-last<15000)return
    save('evidence',packet)
    const {passed,games,crown}=standings(packet)
    console.log(new Date().toISOString(),passed,'/ 99',games,'games, champion',crown.trials,crown.pass,
      r.pass?'confirmed '+(i===99?'champion':i+2):'')
    last=Date.now()
  })
  save('evidence',data)
  summary(data)
}

async function direct(data){
  validateLadder(data)
  const {plan}=data
  const tasks=directTasks(plan.order,plan)
  const cache=existsSync(path('direct-parts'))?read('direct-parts'):{experiment:pilotPlan,parts:{}}
  assert.deepEqual(cache.experiment,pilotPlan)
  const key=t=>t.pair.join('/')
  const remaining=tasks.filter(t=>!cache.parts[key(t)])
  let n=0
  await parallel(remaining,jobs,(result,i)=>{
    cache.parts[key(remaining[i])]=result
    if(++n%50===0||n===remaining.length){
      save('direct-parts',cache)
      console.log(new Date().toISOString(),'pairs',n,'/',remaining.length)
    }
  })
  const matrix=directResults(plan.order,tasks,tasks.map(t=>cache.parts[key(t)]))
  save('direct',{order:plan.order,matrix})
  console.log('Head-to-head games:',tasks.length*2)
}

function release(data,direct){
  const files=publication(data,direct)
  if(base.plan.seed===data.plan.seed){
    const previous=read('direct',results)
    verifyDirect(base.plan.order,previous)
    checkMatchups(direct,previous)
  }
  const cpu=fileURLToPath(new URL('../../lib/cpu/',import.meta.url))
  if(op==='publish'){
    writeRelease(results,cpu,data,direct,files)
    clearProposal()
  }else{
    checkCatalog(data,read('reversiCatalog',cpu))
    assert.equal(readFileSync(resolve(cpu,'reversiOrder.ts'),'utf8').replaceAll('\r\n','\n'),files.source)
    assert.equal(readFileSync(resolve(where,'levels.csv'),'utf8').replaceAll('\r\n','\n'),files.csv)
  }
  summary(data)
}

if(['pilot','select','freeze','verify','direct','publish'].includes(op)){
  // Follow junctions and aliases before allowing any experiment to write.
  const work=statSync(where,{bigint:true,throwIfNoEntry:false})
  if(work)for(const dir of [results,resolve(results,'../legacy')]){
    const source=statSync(dir,{bigint:true})
    assert.ok(work.dev!==source.dev||work.ino!==source.ino,'Use a separate experiment directory')
  }
}
if(['pilot','verify','direct','replay'].includes(op))setPriority(0,constants.priority.PRIORITY_BELOW_NORMAL)
if(op==='pilot')await pilot()
else if(op==='select'){
  const chosen=propose(read('pilot'))
  save('chosen',chosen)
  console.log(chosen)
}else if(op==='freeze')updateLedger(freeze)
else if(op==='verify')await verify(readEvidence())
else if(op==='direct')await direct(readEvidence())
else if(op==='status')summary(readEvidence())
else if(op==='replay'){
  const data=readEvidence()
  publication(data,read('direct'))
  const items=process.argv.slice(5)
  const targets=items.length?items.map(v=>v==='crown'?v:Number(v)):[...data.edges.map((_,i)=>i+2),'crown']
  for(const level of targets){
    await replay(data,level,jobs)
    console.log('Reproduced',level)
  }
}else if(op==='publish')updateLedger(()=>release(readEvidence(),read('direct')))
else if(op==='check')release(readEvidence(),read('direct'))
else throw Error('Expected pilot, select, freeze, verify, direct, status, replay, check or publish')
