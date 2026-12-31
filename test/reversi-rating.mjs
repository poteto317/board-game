import test from 'node:test'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,readFileSync,rmSync,unlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {isolatedLeague} from './reversi-cli.mjs'
import {shortlist,rank,planOrder,newEdge,observe,report,certify,stakes,trialKey,drawOpponent} from '../scripts/reversi/rating.mjs'
import {freeze,nextBatches,verify,replayEdge} from '../scripts/reversi/verify.mjs'
import {publication,legacyPublication,releaseCatalog,checkCatalog,verifyDirect,scoreLine} from '../scripts/reversi/publication.mjs'
import {directTasks,directResults} from '../scripts/reversi/direct.mjs'
import {runBatch} from '../scripts/reversi/batches.mjs'
import {parallel} from '../scripts/reversi/parallel.mjs'

const setup={panel:['easy','v1-6000','v1-8000','v1-20000'],limits:{normal:10,hard:12},seed:'example'}
const roster=['easy',...Array.from({length:96},(_,i)=>'v1-'+(100*i+100)),'normal','v1-19000','hard']
const pilot=roster.map((id,i)=>({id,vs:setup.panel.map(()=>[100-i,0,0,0,0,0,0,0,i])}))
const plan={...setup,order:roster,round:1}
const fill=(edge,count=24)=>{
  for(let i=0;i<count;i++)observe(edge,i%4,[0,0],[2,2])
  return edge
}

function winningEdge(plan,index){
  const edge=newEdge(plan,index)
  const key=trialKey(plan,index,edge.round)
  for(let n=0;n<80;n++)observe(edge,drawOpponent(key,n,plan.panel.length),[0,0],[2,2])
  return edge
}

test('measured scores insert or rerank strategies independently of IDs',()=>{
  const [a,b,c]=[pilot[0],pilot[97],pilot[99]]
  assert.deepEqual(shortlist(pilot,[]),roster)
  assert.throws(()=>shortlist([a,b,c],[]),/100/)
  assert.deepEqual(rank([c,a,b]),['easy','normal','hard'])
  const candidate={...pilot[22],id:'v1-19700'}
  assert.deepEqual(rank([a,b,c,candidate]),['easy','v1-19700','normal','hard'])
  assert.deepEqual(rank([a,b,c,{...candidate,vs:pilot[98].vs}]),['easy','normal','v1-19700','hard'])
  assert.throws(()=>rank([b,b]),/duplicate/i)
  assert.deepEqual(planOrder(pilot,[...roster].reverse()),roster)
  const other=[...pilot]
  ;[other[0],other[1]]=[{...pilot[1],vs:pilot[0].vs},{...pilot[0],vs:pilot[1].vs}]
  assert.throws(()=>planOrder(other,roster),/easy/)
})

test('a quartet is one bounded observation, draws count half and losses on one opponent are allowed',()=>{
  const edge=newEdge(plan,0)
  observe(edge,0,[0,1],[1,2])
  const single=report(edge)
  assert.equal(single.trials,1)
  assert.equal(single.delta,.5)
  assert.ok(Math.abs(single.logE-Math.log(stakes.reduce((a,b)=>a+1+b*.5,0)/stakes.length))<1e-12)
  assert.equal(single.pass,false)
  fill(edge,120)
  for(let i=0;i<32;i++)observe(edge,3,[2,2],[0,0])
  const out=report(edge)
  assert.equal(out.pass,true)
  assert.equal(out.games,153*4)
  assert.equal(out.improved,3)
  assert.equal(out.upper.win,241)
  assert.equal(out.lower.draw,1)
  assert.equal(out.threshold,3960)
  assert.equal(report({...edge,round:2}).threshold,7920)
})

test('ties, reversed results and an improvement against just one opponent cannot qualify',()=>{
  for(const outcomes of [[[1,1],[1,1]],[[2,2],[0,0]],[[0,0],[2,2]]]){
    const e=newEdge(plan,0)
    for(let i=0;i<80;i++)observe(e,0,...outcomes)
    for(let i=1;i<4;i++)observe(e,i,[1,1],[1,1])
    assert.equal(report(e).pass,false)
  }
})

test('a single outlier cannot carry the panel even if another opponent is nominally positive',()=>{
  const edge=newEdge(plan,0)
  for(let i=0;i<80;i++)observe(edge,0,[0,0],[2,2])
  observe(edge,1,[1,1],[1,2])
  for(let j=2;j<4;j++)observe(edge,j,[1,1],[1,1])
  const r=report(edge)
  assert.ok(r.improved===2&&r.logE>Math.log(r.threshold))
  assert.equal(r.pass,false)
  assert.ok(r.minLogE<1)
})

test('the published catalog is reconstructed from accepted releases, never from its output file',()=>{
  const first=['easy','v1-6000','normal','hard']
  const declined=['easy','v1-700','normal','hard']
  const next=['easy','v1-6200','normal','hard']
  const data={plan:{order:next,previous:[first,declined],round:3},releasedRounds:[1]}
  const expected=[...first,'v1-6200']
  assert.deepEqual(releaseCatalog(data),expected)
  assert.doesNotThrow(()=>checkCatalog(data,expected))
  for(const invalid of [expected.toReversed(),expected.slice(1),[...expected,'v1-700']])
    assert.throws(()=>checkCatalog(data,invalid))
  for(const invalid of [[1,1],[0],[3],[2,1]])assert.throws(()=>releaseCatalog({...data,releasedRounds:invalid}))
})

test('publishing requires every adjacent comparison and the exact measured order and conditions',()=>{
  const all=roster.slice(1).map((_,i)=>winningEdge(plan,i))
  assert.deepEqual(certify(plan,pilot,all),roster)
  assert.throws(()=>certify(plan,pilot,all.slice(1)))
  assert.throws(()=>certify(plan,pilot,[all[1],...all.slice(1)]))
  assert.throws(()=>certify(plan,pilot,[newEdge(plan,0),...all.slice(1)]))
  assert.throws(()=>certify({...plan,round:2},pilot,all))
  assert.throws(()=>certify({...plan,seed:'changed'},pilot,all))
  assert.throws(()=>certify({...plan,limits:{normal:8,hard:12}},pilot,all))
  assert.throws(()=>certify({...plan,panel:[...plan.panel].reverse()},pilot,all))
  assert.throws(()=>certify({...plan,order:[...roster].reverse()},pilot,all))
  const invalid=structuredClone(all)
  invalid[0].vs[0][0]=-1
  assert.throws(()=>certify(plan,pilot,invalid))
})

test('parallel and serial batches replay the same independent inputs',async()=>{
  const tasks=[0,1,2].map(index=>({plan,index,from:10,count:8,kind:'verify'}))
  assert.deepEqual(await parallel(tasks,2),tasks.map(runBatch))
  assert.deepEqual(await parallel(tasks,1),tasks.map(runBatch))
})

test('a replacement retires both affected edges and preserves independent unchanged comparisons',()=>{
  const extra={id:'v1-121',vs:setup.panel.map(()=>[197,0,0,0,0,0,0,0,3])}
  const sample={experiment:setup,pilot:[...pilot,extra]}
  const old=freeze(sample,roster)
  old.edges=old.edges.map((_,i)=>winningEdge(old.plan,i))
  const next=freeze(sample,roster.toSpliced(1,1,extra.id),old)
  assert.deepEqual(next.plan.order.slice(0,3),['easy',extra.id,'v1-200'])
  assert.equal(report(next.edges[0]).trials,0)
  assert.equal(report(next.edges[1]).threshold,7920)
  assert.equal(report(next.edges[2]).threshold,3960)
  assert.deepEqual([...new Set(nextBatches(next,100).map(t=>t.index))],[1,0])
  assert.throws(()=>certify(next.plan,next.pilot,next.edges,next.pilotHistory))
  for(const i of [0,1])next.edges[i]=winningEdge(next.plan,i)
  assert.deepEqual(certify(next.plan,next.pilot,next.edges,next.pilotHistory),next.plan.order)
})

test('new measurements can reverse two existing IDs without rewriting past ranks',()=>{
  const early=structuredClone(pilot)
  ;[early[25].vs,early[26].vs]=[early[26].vs,early[25].vs]
  const first=freeze({experiment:setup,pilot:early},roster)
  const old=freeze({experiment:setup,pilot},roster,first)
  old.edges=old.edges.map((_,i)=>winningEdge(old.plan,i))
  const measured=structuredClone(pilot)
  ;[measured[9].vs,measured[10].vs]=[measured[10].vs,measured[9].vs]
  const next=freeze({experiment:setup,pilot:measured},roster,old)
  const {plan,edges}=next
  assert.deepEqual(plan.previous,[first.plan.order,roster])
  assert.deepEqual(plan.order,roster.toSpliced(9,2,roster[10],roster[9]))
  assert.deepEqual(nextBatches(next,80).map(t=>t.index),[10,9,8])
  assert.throws(()=>certify(plan,measured,edges,next.pilotHistory))
  for(const [i,e] of edges.entries()){
    if([8,9,10].includes(i)){
      assert.equal(e.round,3)
      assert.equal(report(e).threshold,15840)
      assert.equal(report(e).trials,0)
      edges[i]=winningEdge(plan,i)
    }else{
      assert.deepEqual(e,old.edges[i])
      assert.equal(trialKey(plan,i,e.round),trialKey(old.plan,i,e.round))
    }
  }
  assert.equal(edges.filter(e=>report(e).pass).length,99)
  assert.deepEqual(certify(plan,measured,edges,next.pilotHistory),plan.order)
  assert.deepEqual(next.pilotHistory,[early,pilot])
  assert.notEqual(next.pilotHistory[1][0].vs,pilot[0].vs)
  assert.throws(()=>certify(plan,measured,edges,[]))
  assert.throws(()=>certify(plan,measured,edges,[early,measured]))
  assert.throws(()=>certify(plan,measured,edges,[early,pilot.slice(1)]))
  const duplicate=pilot.with(0,pilot[1])
  assert.throws(()=>certify(plan,measured,edges,[early,duplicate]))
  assert.throws(()=>certify({...plan,previous:[first.plan.order,plan.order]},measured,edges,next.pilotHistory))
  assert.throws(()=>certify({...plan,order:roster},measured,edges,next.pilotHistory))
})

test('an intact pairing shifted by an insertion resumes its original stream at its new level',()=>{
  const added={id:'v1-175',vs:setup.panel.map(()=>[197,0,0,0,0,0,0,0,3])}
  const sample={experiment:setup,pilot:[...pilot,added]}
  const prev=freeze(sample,roster)
  const batch=(data,index,from)=>runBatch({kind:'verify',plan:data.plan,index,from,count:8})
  prev.edges[9]=batch(prev,9,0)
  const changed=roster.toSpliced(1,0,added.id).toSpliced(40,1)
  const next=freeze(sample,changed,prev)
  assert.equal(next.edges[10].round,1)
  assert.deepEqual(next.edges[10],prev.edges[9])
  assert.deepEqual(batch(next,10,8),batch(prev,9,8))
  assert.equal(next.edges[1].round,2)
  assert.equal(next.edges[39].round,2)
  assert.equal(next.edges[40].round,1)
  const restored=freeze(sample,roster,next)
  assert.equal(restored.edges[0].round,1)
  assert.equal(restored.edges[1].round,3)
  assert.equal(restored.edges[9].round,1)
  assert.deepEqual(batch(restored,9,24),batch(prev,9,24))
})

test('confirmation resumes at the next trial, never reusing a completed range',async()=>{
  const data=freeze({experiment:setup,pilot},roster)
  for(const e of data.edges.slice(1))fill(e,36)
  await verify(data,1,8,()=>{})
  assert.equal(report(data.edges[0]).trials,8)
  assert.equal(nextBatches(data,16)[0].from,8)
  await verify(data,2,16,()=>{})
  assert.deepEqual(data.edges[0],runBatch({kind:'verify',plan:data.plan,index:0,from:0,count:16}))
  await replayEdge(data,2,2)
  await assert.rejects(replayEdge(data,1,2),/level/)
  data.edges[0].vs[0][0]++
  await assert.rejects(replayEdge(data,2,2),/do not reproduce/)
})

test('each unordered pair gets both seats in the direct tournament',()=>{
  const players=['easy','v1-2000','v1-5000','normal']
  const tasks=directTasks(players,setup)
  assert.equal(tasks.length,6)
  assert.equal(new Set(tasks.map(t=>t.pair.join('/'))).size,6)
  const matrix=directResults(players,tasks,tasks.map(runBatch))
  const table={order:players,matrix}
  verifyDirect(players,table)
  assert.throws(()=>verifyDirect(players,{...table,order:[...players].reverse()}))
  assert.throws(()=>verifyDirect(players,{...table,matrix:matrix.slice(1)}))
  for(const invalid of [null,[1,3],[0],matrix[0][1].map(v=>(v+1)%3)]){
    const copy=structuredClone(table)
    copy.matrix[0][1]=invalid
    assert.throws(()=>verifyDirect(players,copy))
  }
  assert.deepEqual(scoreLine([[0,1],null,[2,2],[1,0]]),{win:2,draw:2,loss:2})
  for(const [i,row] of matrix.entries())for(const [j,games] of row.entries()){
    if(i===j)assert.equal(games,null)
    else assert.deepEqual(games,matrix[j][i].toReversed().map(points=>2-points))
  }
})

test('an empty work directory inherits the published rounds instead of restarting at round one',()=>{
  const work=mkdtempSync(join(tmpdir(),'reversi-next-'))
  try{
    const last=JSON.parse(readFileSync(new URL('../scripts/reversi/results/evidence.json',import.meta.url),'utf8'))
    const {experiment,pilot,plan}=last
    const chosen=plan.order.slice()
    const original=pilot[0].find(p=>p.id===chosen[1])
    const upper=pilot[0].find(p=>p.id===chosen[2])
    const candidate=pilot[0].find(row=>!chosen.includes(row.id)&&
      rank([row,original,upper]).at(-1)===upper.id&&rank([row,pilot[0][0]])[0]==='easy')
    chosen[1]=candidate.id
    const save=(file,value)=>writeFileSync(join(work,file+'.json'),JSON.stringify(value))
    const run=isolatedLeague(work)
    const freezeNext=()=>run('freeze')
    const result=()=>JSON.parse(readFileSync(join(work,'evidence.json'),'utf8'))
    save('pilot',{experiment,pilot})
    save('chosen',plan.order)
    freezeNext()
    assert.deepEqual(result(),last)
    unlinkSync(join(work,'evidence.json'))
    save('chosen',chosen)
    freezeNext()
    const next=result()
    assert.equal(next.plan.round,plan.round+1)
    assert.deepEqual(next.plan.previous,[...plan.previous,plan.order])
    assert.deepEqual(next.releasedRounds,[...last.releasedRounds,plan.round])
    const changed=next.edges[0]
    assert.equal(report(changed).threshold,100*2**(plan.round+1)/.05)
    assert.equal(report(changed).trials,0)
    assert.deepEqual(next.edges.at(-1),last.edges.at(-1))
    save('chosen',plan.order)
    freezeNext()
    const third=result()
    assert.equal(third.plan.round,plan.round+2)
    assert.deepEqual(third.releasedRounds,next.releasedRounds)
    assert.equal(third.edges[0].round,plan.round+2)
    const modified=structuredClone(next)
    modified.pilotHistory[modified.pilotHistory.length-1]=structuredClone(pilot)
    modified.pilotHistory.at(-1)[0][0].vs[0][0]++
    for(const invalid of [modified,{...next,pilotHistory:[]},{...next,releasedRounds:[]},
      {...next,plan:{...next.plan,previous:[...plan.previous,chosen]}},
      {...next,plan:{...next.plan,round:1,previous:[]}}]){
      save('evidence',invalid)
      assert.throws(freezeNext)
    }
  }finally{rmSync(work,{recursive:true,force:true})}
})

test('the previous release can still be audited with its original criteria',()=>{
  const read=name=>readFileSync(new URL('../scripts/reversi/legacy/'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const data=JSON.parse(read('evidence.json'))
  const {csv,catalog}=legacyPublication(data,JSON.parse(read('direct.json')))
  assert.equal(csv,read('levels.csv'))
  assert.deepEqual(catalog,data.plan.order)
  assert.deepEqual(['easy','normal','hard'].map(id=>catalog.indexOf(id)+1),[1,93,100])
})

test('opponent bin totals must match the draws at the recorded trial indices',()=>{
  const data=JSON.parse(readFileSync(new URL('../scripts/reversi/results/evidence.json',import.meta.url),'utf8'))
  const direct=JSON.parse(readFileSync(new URL('../scripts/reversi/results/direct.json',import.meta.url),'utf8'))
  const {vs}=data.edges[0]
  ;[vs[0],vs[1]]=[vs[1],vs[0]]
  assert.throws(()=>publication(data,direct),/opponent draws/i)
})

test('publication regenerates the source without the current ranking or game engine',()=>{
  // Hide only the generated module, including indirect imports. Never move a
  // real source file while other tests or the build may be using it.
  const blocker=`export function resolve(id,ctx,next){
    if(id.endsWith('/reversiOrder.ts'))throw Error('Ranking has not been built yet')
    if(id.endsWith('/match.mjs')||id==='chess.js')throw Error('Unexpected game engine dependency')
    return next(id,ctx)
  }`
  const program=`
    import {register} from 'node:module'
    import {readFileSync} from 'node:fs'
    register('data:text/javascript,'+encodeURIComponent(${JSON.stringify(blocker)}))
    const {publication}=await import('./scripts/reversi/publication.mjs')
    const read=name=>JSON.parse(readFileSync('scripts/reversi/results/'+name+'.json','utf8'))
    process.stdout.write(publication(read('evidence'),read('direct')).source)
  `
  const actual=execFileSync(process.execPath,['--experimental-strip-types','--input-type=module','-e',program],
    {cwd:new URL('../',import.meta.url),encoding:'utf8',windowsHide:true})
  assert.equal(actual,readFileSync(new URL('../lib/cpu/reversiOrder.ts',import.meta.url),'utf8').replaceAll('\r\n','\n'))
})

test('the shipped levels and score sheet are regenerated from the confirmed tournament',()=>{
  const read=name=>readFileSync(new URL(name,import.meta.url),'utf8').replaceAll('\r\n','\n')
  const data=JSON.parse(read('../scripts/reversi/results/evidence.json'))
  const direct=JSON.parse(read('../scripts/reversi/results/direct.json'))
  const {source,csv,catalog}=publication(data,direct)
  assert.deepEqual(catalog,JSON.parse(read('../lib/cpu/reversiCatalog.json')))
  assert.equal(source,read('../lib/cpu/reversiOrder.ts'))
  assert.equal(csv,read('../scripts/reversi/results/levels.csv'))
  const rows=csv.trim().split('\n').map(row=>row.split(','))
  assert.equal(rows.length,101)
  assert.ok(rows.every(row=>row.length===rows[0].length))
  assert.deepEqual(rows.slice(1).map(row=>row[1]),data.plan.order)
  const fixtures=directTasks(direct.order,data.plan)
  for(const [i,j] of [[0,1],[10,35],[48,98]]){
    const task=fixtures.find(game=>game.i===i&&game.j===j)
    assert.deepEqual(runBatch(task),direct.matrix[i][j])
  }
  const missing=structuredClone(data)
  missing.pilot[0][0].vs[0][1]++
  assert.throws(()=>publication(missing,direct))
  assert.throws(()=>publication({...data,edges:data.edges.slice(1)},direct))
  assert.throws(()=>publication(data,{...direct,order:direct.order.toReversed()}))
})

// The timed set is an independent example on one device. Its moves can
// be checked against the ordinary rules without relying on a clock speed.
test('timed comparisons cover both seats and finish legally for all three upper opponents',async()=>{
  const {initial,legal,play}=await import('../lib/game.ts')
  const {publishedOrder}=await import('../scripts/reversi/publication.mjs')
  const read=file=>JSON.parse(readFileSync(new URL('../scripts/reversi/results/'+file+'.json',import.meta.url)))
  const {round,games:rows}=read('clock-games')
  const reversiOrder=publishedOrder(read('evidence'),round)
  assert.equal(rows.length,48)
  assert.equal(reversiOrder[69],'hard')
  const seen=new Set()
  for(const {level,id,seat,n,key,moves,elapsed,score} of rows){
    assert.ok([71,85,100].includes(level)&&[0,1].includes(seat))
    assert.ok(Number.isInteger(n)&&n>=0&&n<8)
    assert.equal(id,reversiOrder[level-1])
    assert.equal(key,'reversi-52-v2/live/'+id+'/hard')
    seen.add([level,n,seat].join('/'))
    let pos=initial('reversi')
    const count=[0,0]
    for(const to of moves){
      assert.ok(!pos.outcome&&legal(pos).includes(to))
      count[pos.turn===seat?0:1]++
      pos=play(pos,{to})
    }
    assert.ok(pos.outcome)
    assert.equal(score,pos.outcome.winner===null?.5:Number(pos.outcome.winner===seat))
    assert.deepEqual(elapsed.map(times=>times.length),count)
    assert.ok(elapsed.flat().every(t=>Number.isFinite(t)&&t>=0))
  }
  assert.equal(seen.size,48)
})

test('timed records belong to their release, even if a later Lv.85 chooses a different policy',async()=>{
  const {publishedOrder}=await import('../scripts/reversi/publication.mjs')
  const read=file=>JSON.parse(readFileSync(new URL('../scripts/reversi/results/'+file+'.json',import.meta.url)))
  const {round,games}=read('clock-games')
  const data=read('evidence')
  assert.equal(round,3)
  const original=publishedOrder(data,round)
  const id=games.find(g=>g.level===85).id
  const next={plan:{round:4,order:original.with(84,'v2-21953'),previous:[...data.plan.previous.slice(0,2),original]},
    releasedRounds:[2,3]}
  assert.equal(publishedOrder(next,round)[84],id)
  assert.notEqual(publishedOrder(next,4)[84],id)
  assert.throws(()=>publishedOrder(next,1),/unpublished/i)
  assert.throws(()=>publishedOrder(next,5),/unpublished/i)
})
