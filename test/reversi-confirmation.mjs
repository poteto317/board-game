import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,mkdirSync,rmSync,writeFileSync,renameSync,readdirSync,symlinkSync,existsSync,realpathSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {pilotPlan,pilotTasks,partKey,assemblePilot,selectBand,bandScores} from '../scripts/reversi/pilot.mjs'
import {observe,drawOpponent,report,championReport} from '../scripts/reversi/rating.mjs'
import {freezeLadder,validateLadder,continuePublished} from '../scripts/reversi/confirmation.mjs'
import {publication,releaseCatalog,checkMatchups} from '../scripts/reversi/publication.mjs'
import {writeRelease} from '../scripts/reversi/releaseFiles.mjs'
import {contrast} from '../scripts/reversi/sampling.mjs'
import {verifyLadder,replay,runRanges} from '../scripts/reversi/trials.mjs'
import {runBatch} from '../scripts/reversi/batches.mjs'
import {isolatedLeague} from './reversi-cli.mjs'
import {propose} from '../scripts/reversi/runPilot.mjs'

const legacy=JSON.parse(readFileSync(new URL('../scripts/reversi/legacy/evidence.json',import.meta.url)))
// Small deterministic test fixture with increasing pilot curves, independent
// of the actual new rankings. Sample counts and both boundary pilots matter.
function fixture(){
  const parts={}
  for(const t of pilotTasks(pilotPlan)){
    const p=t.stage===undefined?Number(t.band===1&&t.id==='hard'):
      t.stage===5?.9-.8*t.k/60:.1+.8*(t.stage*60+t.k-(t.band===1?0:180))/(t.band===1?240:120)
    const vs=t.plan.panel.map((_,i)=>{
      const wins=Math.min(t.count,Math.max(0,Math.round(t.count*8*p)-i*t.count))
      return [t.count-wins,0,0,0,0,0,0,0,wins]
    })
    parts[partKey(t)]={id:t.id,vs}
  }
  const pilot=assemblePilot(legacy.pilot,parts)
  const low=selectBand(legacy.plan.order.slice(0,legacy.plan.order.indexOf('normal')+1),bandScores(pilot[0]),35)
  const middle=Array.from({length:34},(_,i)=>'v2-'+(1024+320*i))
  const top=Array.from({length:30},(_,i)=>'v2-'+(12400+272*i))
  return {sample:{experiment:pilotPlan,pilot},order:[...low,...middle,'hard',...top]}
}
const {sample,order}=fixture()
const blank=()=>freezeLadder(sample,order,legacy)
function winning(){
  const data=blank()
  for(const edge of data.edges)for(let n=0;n<96;n++)
    observe(edge,drawOpponent(edge.key,n,8),[0,0],[2,2])
  data.crown.vs[0][8]=32
  return data
}
const direct={order,matrix:order.map((_,i)=>order.map((_,j)=>i===j?null:[1,1]))}

test('third round reserves a separate test for the champion; conditional gains are converted for CSV',()=>{
  const data=winning()
  assert.equal(data.plan.round,3)
  assert.deepEqual(data.releasedRounds,[2])
  assert.ok(data.edges.every(e=>e.round===3&&report(e).threshold===16000))
  assert.deepEqual(data.crown.pair,[order.at(-1),'hard'])
  const r=championReport(data.crown)
  assert.equal(r.pass,true)
  assert.equal(r.games,64)
  assert.equal(r.threshold,16000)
  assert.equal(r.score,1)
  const {csv,catalog}=publication(data,direct)
  assert.deepEqual(catalog,[...new Set([...legacy.plan.order,...order])])
  const [keys,...rows]=csv.trim().split('\n').map(row=>row.split(','))
  const i=36,edge=data.edges[i-1],mass=contrast(...edge.pair).mass
  assert.ok(mass<1)
  const at=field=>Number(rows[i][keys.indexOf(field)])
  assert.ok(Math.abs(at('mass')-mass)<1e-8)
  assert.ok(Math.abs(at('score_gain')-mass*report(edge).delta)<1e-8)
  assert.equal(at('direct_draws'),198)
  assert.equal(at('direct_wins'),0)
  assert.ok(!keys.includes('upper_wins'))
})

test('no publication if any comparison, opponent, crown, pilot or legacy condition is missing',()=>{
  const good=winning()
  const modify=(f,pattern)=>{
    const bad=structuredClone(good)
    f(bad)
    assert.throws(()=>publication(bad,direct),pattern)
  }
  modify(d=>d.edges.pop())
  modify(d=>d.edges[83].vs.forEach(row=>row.fill(0)),/Unconfirmed/)
  modify(d=>d.edges[21].vs[0][8]++,/Opponent draws/)
  modify(d=>d.edges[4].key+='changed')
  modify(d=>d.edges[4].round=2)
  modify(d=>d.crown.vs[0].fill(0),/champion/i)
  modify(d=>{d.crown.vs[0][0]=64},/champion/i)
  modify(d=>{d.crown.pair[0]=order[90]})
  modify(d=>d.crown.key=d.edges[98].key)
  modify(d=>d.pilot[1].splice(1,1))
  modify(d=>d.pilot[2].shift())
  modify(d=>d.pilot[1].shift())
  modify(d=>d.pilot[0].pop())
  modify(d=>d.experiment.bands[2].panel=d.experiment.bands[1].panel)
  modify(d=>d.plan.order[35]='normal')
  modify(d=>d.plan.order[69]='v2-12288')
  modify(d=>d.plan.order[34]='v2-222')
  modify(d=>d.plan.previous[1].pop())
  modify(d=>d.releasedRounds=[])
  const e=blank().edges[0]
  for(let i=0;i<200;i++)observe(e,0,[0,0],[2,2])
  for(let i=1;i<8;i++)observe(e,i,[1,1],i===1?[1,2]:[1,1])
  assert.equal(report(e).pass,false)
})

test('only unchanged comparisons keep their original series after a rank moves',()=>{
  const first=winning()
  assert.deepEqual(freezeLadder(sample,order,first),first)
  const nextOrder=order.toSpliced(35,1).toSpliced(68,0,'v2-12100')
  const next=freezeLadder(sample,nextOrder,first)
  assert.equal(next.plan.round,4)
  assert.deepEqual(next.edges[36],first.edges[37])
  assert.equal(next.edges[34].round,4)
  assert.equal(report(next.edges[34]).threshold,32000)
  assert.equal(report(next.edges[34]).trials,0)
  assert.deepEqual(next.crown,first.crown)
  assert.equal(championReport(next.crown).threshold,16000)
  const replaced=freezeLadder(sample,order.with(-1,'v2-20480'),first)
  assert.equal(championReport(replaced.crown).threshold,32000)
  assert.equal(championReport(replaced.crown).trials,0)
  const restored=freezeLadder(sample,order,replaced)
  assert.equal(restored.crown.round,5)
  assert.equal(restored.edges[98].round,5)
  assert.equal(restored.edges[97].round,3)
  assert.notEqual(restored.crown.key,first.crown.key)
  assert.doesNotThrow(()=>validateLadder(restored))
  assert.throws(()=>validateLadder({...restored,crown:first.crown}))
  // The earlier measurement must still explain the old order.
  const refreshed=structuredClone(sample)
  const row=refreshed.pilot[1].at(-1).vs[0]
  row[0]++;row[8]--
  const update=freezeLadder(refreshed,order,first)
  assert.doesNotThrow(()=>validateLadder(update))
  assert.deepEqual(update.edges,first.edges)
  assert.equal(update.plan.round,4)
  assert.throws(()=>validateLadder({...update,pilotHistory:[]}))
})

test('another working directory cannot rewind the published alpha budget or catalog',()=>{
  const first=winning()
  const second=freezeLadder(sample,order.with(-1,'v2-20480'),first,first)
  assert.deepEqual(second.releasedRounds,[2,3])
  assert.doesNotThrow(()=>continuePublished(second,first))
  assert.throws(()=>continuePublished(second,winning().plan))
  assert.throws(()=>continuePublished(first,second))
  assert.throws(()=>continuePublished({...second,releasedRounds:[2]},first))
  const stale=structuredClone(first)
  stale.crown.vs[0][8]++
  assert.throws(()=>continuePublished(stale,first))
})

test('confirmation resumes from a contiguous prefix and replays exactly, independently of job count',async()=>{
  const data=winning()
  const edge=data.edges[36]
  edge.vs.forEach(row=>row.fill(0))
  const slots=[]
  await verifyLadder(data,2,10,(d,i)=>slots.push([i,report(d.edges[i]).trials]))
  assert.equal(report(edge).trials,10)
  assert.deepEqual(slots.at(-1),[36,10])
  const once=structuredClone(edge)
  await verifyLadder(data,3,22,()=>{})
  assert.equal(report(edge).trials,22)
  assert.notDeepEqual(edge.vs,once.vs)
  const ranges=runRanges(edge,0,22,10)
  assert.deepEqual(ranges.map(t=>[t.from,t.count]),[[0,10],[10,10],[20,2]])
  assert.deepEqual(edge.vs,runBatch({...ranges[0],count:22}).vs)
  await replay(data,38,2)
  await assert.rejects(replay(data,1,1))
  edge.vs[0][0]++
  await assert.rejects(replay(data,38,1),/reproduce/i)
  await assert.rejects(verifyLadder(data,1,24,()=>{}),/Opponent draws/)
})

test('the CLI freezes the full pilot before starting any confirmation and refuses an incomplete release',()=>{
  const where=mkdtempSync(join(tmpdir(),'reversi-full-pilot-'))
  const save=(name,value)=>writeFileSync(join(where,name+'.json'),JSON.stringify(value))
  try{
    const run=isolatedLeague(where)
    save('pilot',sample)
    save('chosen',order)
    run('freeze')
    const a=JSON.parse(readFileSync(join(where,'evidence.json')))
    assert.deepEqual(a.plan.order,order)
    assert.equal(a.edges.length,99)
    assert.ok(a.plan.round>=3)
    assert.equal(championReport(a.crown).pass,false)
    run('freeze')
    assert.deepEqual(JSON.parse(readFileSync(join(where,'evidence.json'))),a)
    save('direct',direct)
    assert.throws(()=>run('check'),/Unconfirmed/)
    save('chosen',order.with(34,order[33]))
    assert.throws(()=>run('freeze'),/Duplicate/)
    assert.deepEqual(JSON.parse(readFileSync(join(where,'evidence.json'))),a)
  }finally{rmSync(where,{recursive:true,force:true})}
})

test('shortlisting preserves space between interior points when the boundary margin is wider',()=>{
  const ids=propose(sample)
  assert.equal(ids[0],'easy')
  assert.equal(ids[34],'normal')
  assert.equal(ids[69],'hard')
  assert.equal(ids[99],'v2-20480')
  for(const [lo,high] of [[35,69],[70,100]]){
    const ns=ids.slice(lo,high).map(id=>Number(id.slice(3)))
    for(let i=1;i<ns.length;i++){
      const gap=lo===35?ns[i]-ns[i-1]:ns[i-1]-ns[i]
      assert.ok(gap>=(lo===35?96:48),'crowded choices at '+(lo+i+1))
    }
  }
})

test('public evidence keeps each pilot and comparison readable without changing any counts',async()=>{
  const {formatResults}=await import('../scripts/reversi/publication.mjs')
  for(const value of [winning(),direct,{...winning(),pilotHistory:[null,sample.pilot]}]){
    const text=formatResults(value)
    assert.deepEqual(JSON.parse(text),value)
    assert.ok(text.endsWith('\n'))
    assert.ok(text.split('\n').every(line=>line.length<5000))
  }
})

test('a failed release keeps every file and the previous catalog intact on retry',()=>{
  const root=mkdtempSync(join(tmpdir(),'reversi-publish-'))
  const data=winning(),generated=publication(data,direct)
  const baseline={
    'evidence.json':JSON.stringify(legacy),'direct.json':'old table','levels.csv':'old scores',
    'reversiCatalog.json':JSON.stringify(legacy.plan.order),'reversiOrder.ts':'old ranking'
  }
  try{
    for(const [name,text] of Object.entries(baseline))writeFileSync(join(root,name),text)
    for(const file of ['reversiCatalog.json','reversiOrder.ts','evidence.json']){
      const replace=(from,to)=>{
        if(to===join(root,file))throw Error('Injected failure')
        renameSync(from,to)
      }
      assert.throws(()=>writeRelease(root,root,data,direct,generated,replace),/Injected failure/)
      const saved=JSON.parse(readFileSync(join(root,'evidence.json')))
      assert.equal(saved.plan.round,2,'never mark an interrupted release as published')
      const revised=order.with(-1,'v2-20480')
      const retry=freezeLadder(sample,revised,data,saved)
      assert.ok(!releaseCatalog(retry).includes(order.at(-1)),'withdrawn candidate stayed private')
      for(const [name,text] of Object.entries(baseline))assert.equal(readFileSync(join(root,name),'utf8'),text,name)
      assert.deepEqual(readdirSync(root).sort(),Object.keys(baseline).sort())
    }
    writeRelease(root,root,data,direct,generated)
    assert.deepEqual(JSON.parse(readFileSync(join(root,'evidence.json'))),data)
    assert.deepEqual(JSON.parse(readFileSync(join(root,'direct.json'))),direct)
    assert.deepEqual(JSON.parse(readFileSync(join(root,'reversiCatalog.json'))),generated.catalog)
    assert.equal(readFileSync(join(root,'reversiOrder.ts'),'utf8'),generated.source)
    assert.equal(readFileSync(join(root,'levels.csv'),'utf8'),generated.csv)
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('the CLI protects published folders reached by an alias or a different spelling',()=>{
  const root=mkdtempSync(join(tmpdir(),'reversi-alias-'))
  try{
    for(const name of ['results','legacy']){
      const folder=fileURLToPath(new URL('../scripts/reversi/'+name,import.meta.url))
      const alias=join(root,name)
      symlinkSync(folder,alias,'junction')
      const original=readFileSync(join(folder,'evidence.json'))
      const reject=path=>assert.throws(()=>execFileSync(process.execPath,
        ['--experimental-strip-types','scripts/reversi/league.mjs','select',path],
        {cwd:new URL('../',import.meta.url),windowsHide:true,stdio:'pipe'}),/Use a separate experiment directory/)
      reject(alias)
      const upper=join(folder,'..',name.toUpperCase())
      if(existsSync(upper)&&realpathSync.native(upper)===realpathSync.native(folder))reject(upper)
      assert.deepEqual(readFileSync(join(folder,'evidence.json')),original)
    }
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('published comparison counts survive rank movement and reject edits even with unchanged totals',()=>{
  const first=winning()
  const shifted=order.toSpliced(35,1).toSpliced(68,0,'v2-12100')
  const next=freezeLadder(sample,shifted,first,first)
  assert.equal(next.edges[36].key,first.edges[37].key)
  assert.doesNotThrow(()=>continuePublished(next,first))
  const changed=structuredClone(next)
  const row=changed.edges[36].vs.find(r=>r[8]>0)
  row[8]--;row[7]++
  assert.doesNotThrow(()=>validateLadder(changed))
  assert.throws(()=>continuePublished(changed,first),/published comparison/i)
})

test('a continuing champion cannot add games to the published comparison',()=>{
  const first=winning()
  const next=freezeLadder(sample,order.with(35,'v2-1100'),first,first)
  next.crown.vs[0][8]++
  assert.ok(championReport(next.crown).pass)
  assert.throws(()=>continuePublished(next,first),/published comparison/i)
})

test('different work directories share the unpublished rounds and cannot fork the same budget',()=>{
  const root=mkdtempSync(join(tmpdir(),'reversi-round-'))
  try{
    const run=isolatedLeague(root)
    const reserve=(folder,ranking)=>{
      const where=join(root,folder)
      mkdirSync(where,{recursive:true})
      writeFileSync(join(where,'pilot.json'),JSON.stringify(sample))
      writeFileSync(join(where,'chosen.json'),JSON.stringify(ranking))
      run('freeze',where)
      return JSON.parse(readFileSync(join(where,'evidence.json')))
    }
    const a=reserve('first',order)
    const lock=join(root,'runner/scripts/reversi/pending.lock')
    writeFileSync(lock,'busy')
    assert.throws(()=>reserve('blocked',order.with(35,'v2-1100')),/EEXIST/)
    assert.equal(readFileSync(lock,'utf8'),'busy')
    rmSync(lock)
    assert.deepEqual(reserve('copy',order),a)
    const b=reserve('second',order.with(35,'v2-1100'))
    assert.equal(b.plan.round,a.plan.round+1)
    assert.deepEqual(b.plan.previous.at(-1),a.plan.order)
    assert.equal(report(b.edges[34]).threshold,2*report(a.edges[34]).threshold)
    assert.equal(b.edges[36].key,a.edges[36].key)
    assert.deepEqual(b.releasedRounds,a.releasedRounds)
    assert.throws(()=>run('verify',join(root,'first')),/superseded/i)
    const c=reserve('first',order)
    assert.equal(c.plan.round,b.plan.round+1)
    assert.notEqual(c.edges[34].key,a.edges[34].key)
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('symmetric edits to an already published direct result are rejected before saving',()=>{
  const root=mkdtempSync(join(tmpdir(),'reversi-pair-'))
  try{
    const run=isolatedLeague(root)
    const read=name=>readFileSync(new URL('../scripts/reversi/results/'+name+'.json',import.meta.url))
    const modified=JSON.parse(read('direct'))
    modified.matrix[0][2]=[1,1]
    modified.matrix[2][0]=[1,1]
    assert.notDeepEqual(modified,JSON.parse(read('direct')))
    writeFileSync(join(root,'evidence.json'),read('evidence'))
    writeFileSync(join(root,'direct.json'),JSON.stringify(modified))
    assert.throws(()=>run('publish'),/Changed published matchup/i)
    assert.deepEqual(JSON.parse(readFileSync(join(root,'runner/scripts/reversi/results/direct.json'))),JSON.parse(read('direct')))
  }finally{rmSync(root,{recursive:true,force:true})}
})

test('an unchanged pair keeps its direct record after both ranks move, while reversed games have another seed',()=>{
  const before={order:['a','b','c'],matrix:[[null,[0,0],[0,2]],[[2,2],null,[2,2]],[[0,2],[0,0],null]]}
  const shifted={order:['b','c','a'],matrix:[[null,[2,2],[1,1]],[[0,0],null,[1,1]],[[1,1],[1,1],null]]}
  assert.doesNotThrow(()=>checkMatchups(shifted,before))
  shifted.matrix[0][1]=[1,1]
  shifted.matrix[1][0]=[1,1]
  assert.throws(()=>checkMatchups(shifted,before),/b vs c/)
})
