import {writeFileSync,readFileSync,renameSync,existsSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {experiment,candidates,pilotTrials} from './experiment.mjs'
import {parallel} from './parallel.mjs'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {shortlist,pilotScore,merge,report} from './rating.mjs'
import {directTasks,directResults} from './direct.mjs'
import {publication,checkCatalog} from './publication.mjs'
import {freeze,historyAfter,verify,status,replayEdge} from './verify.mjs'

const where=resolve(process.argv[3]??'work/reversi')
const jobs=Number(process.argv[4]??4)
const path=file=>resolve(where,file+'.json')
const read=file=>JSON.parse(readFileSync(path(file),'utf8'))
function save(file,data){
  mkdirSync(where,{recursive:true})
  writeFileSync(path(file)+'.tmp',JSON.stringify(data)+'\n')
  renameSync(path(file)+'.tmp',path(file))
}
// A fresh working directory continues the published experiment. A stale
// work file must not reset its error budget or reuse a previous trial stream.
const published=()=>JSON.parse(readFileSync(new URL('./results/evidence.json',import.meta.url),'utf8'))
const roundsAfter=base=>[...base.releasedRounds??[],base.plan.round]

function requireContinuation(packet,base){
  assert.deepEqual(packet.experiment,experiment)
  assert.deepEqual(base.experiment,experiment)
  const round=base.plan.round
  if(packet.plan.round===round){
    assert.deepEqual(packet,base,'A different result already exists for this published round')
    return
  }
  assert.ok(packet.plan.round>round,'Cannot rewind a published experiment')
  assert.deepEqual(packet.plan.previous?.slice(0,round),[...base.plan.previous??[],base.plan.order],
    'Missing published trial history')
  assert.deepEqual(packet.pilotHistory?.slice(0,round),historyAfter(base),'Missing published pilot history')
  assert.deepEqual(packet.releasedRounds,roundsAfter(base),'Missing published catalog history')
}

function readEvidence(){
  const data=read('evidence')
  requireContinuation(data,published())
  return data
}

async function pilot(){
  const tasks=[]
  for(const id of candidates()){
    const count=pilotTrials(id)
    const chunk=id==='hard'?1:32
    for(let from=0;from<count;from+=chunk)tasks.push({kind:'pilot',id,plan:experiment,from,count:chunk})
  }
  const data=existsSync(path('pilot-parts'))?read('pilot-parts'):{experiment,parts:{}}
  if(JSON.stringify(data.experiment)!==JSON.stringify(experiment))throw Error('Pilot conditions changed')
  const key=t=>t.id+'/'+t.from
  const remaining=tasks.filter(t=>!data.parts[key(t)])
  let n=0
  await parallel(remaining,jobs,(answer,i)=>{
    const task=remaining[i]
    data.parts[key(task)]=answer
    if(++n%16===0||n===remaining.length||task.id==='hard'){
      save('pilot-parts',data)
      console.log(new Date().toISOString(),'pilot',n,'/',remaining.length,task.id)
    }
  })
  const rows=new Map()
  for(const task of tasks){
    const part=data.parts[key(task)]
    if(!rows.has(part.id))rows.set(part.id,part)
    else merge(rows.get(part.id),part)
  }
  const pilot=[...rows.values()]
  save('pilot',{experiment,pilot})
  console.table(pilot.map(row=>({id:row.id,score:pilotScore(row)})))
}
function summary(data){
  console.log(status(data.edges))
  data.edges.forEach((edge,i)=>{
    const r=report(edge)
    if(!r.pass)console.log(i+2,edge.pair.join('/'),r.trials,'gap',r.delta.toFixed(5),'minimum log E',r.minLogE.toFixed(3))
  })
}

const op=process.argv[2]
if(op==='pilot')await pilot()
else if(op==='select'){
  const sample=read('pilot')
  assert.deepEqual(sample.experiment,experiment)
  const chosen=shortlist(sample.pilot,[...experiment.panel,'v1-10000','v1-30000'])
  save('chosen',chosen)
  console.log(chosen)
}else if(op==='freeze'){
  const sample=read('pilot')
  assert.deepEqual(sample.experiment,experiment)
  const base=published()
  const previous=existsSync(path('evidence'))?read('evidence'):base
  requireContinuation(previous,base)
  const packet=freeze(sample,read('chosen'),previous)
  if(isDeepStrictEqual(packet.plan.order,previous.plan.order)&&isDeepStrictEqual(packet.pilot,previous.pilot)){
    if(!existsSync(path('evidence')))save('evidence',previous)
    console.log('Unchanged order and pilot, resuming round',previous.plan.round)
  }else{
    packet.releasedRounds=roundsAfter(base)
    save('attempt-'+previous.plan.round,previous)
    save('evidence',packet)
    console.log('Round',packet.plan.round,packet.plan.order)
  }
}else if(op==='verify'){
  const packet=readEvidence()
  const max=Number(process.argv[5]??65536)
  assert.ok(Number.isSafeInteger(max)&&max>0)
  await verify(packet,jobs,max,data=>save('evidence',data))
  summary(packet)
}else if(op==='direct'){
  const {plan}=readEvidence()
  const tasks=directTasks(plan.order,plan)
  let n=0
  const games=await parallel(tasks,jobs,()=>{
    if(++n%100===0||n<100&&n%10===0)console.log(new Date().toISOString(),'pairs',n,'/',tasks.length)
  })
  const matrix=directResults(plan.order,tasks,games)
  save('direct',{order:plan.order,matrix})
  console.log('Head-to-head games:',tasks.length*2)
}else if(op==='replay'){
  const data=read('evidence')
  publication(data,read('direct'))
  const targets=process.argv[5]?[Number(process.argv[5])]:data.edges.map((_,i)=>i+2)
  for(const level of targets){
    await replayEdge(data,level,jobs)
    console.log('Reproduced levels',level-1,'and',level)
  }
}else if(op==='status')summary(read('evidence'))
else if(op==='check'||op==='publish'){
  const data=readEvidence()
  const {source,csv,catalog}=publication(data,read('direct'))
  const table=resolve(where,'levels.csv')
  const target=fileURLToPath(new URL('../../lib/cpu/reversiOrder.ts',import.meta.url))
  const catalogFile=new URL('../../lib/cpu/reversiCatalog.json',import.meta.url)
  if(op==='publish'){
    writeFileSync(catalogFile,JSON.stringify(catalog,null,2)+'\n')
    writeFileSync(table,csv)
    writeFileSync(target,source)
  }else{
    checkCatalog(data,JSON.parse(readFileSync(catalogFile,'utf8')))
    assert.equal(readFileSync(target,'utf8').replaceAll('\r\n','\n'),source)
    assert.equal(readFileSync(table,'utf8').replaceAll('\r\n','\n'),csv)
  }
  summary(data)
}else throw Error('Expected pilot, select, freeze, verify, direct, status, replay, check or publish')
