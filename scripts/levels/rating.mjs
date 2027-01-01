import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {stakes,logMean} from '../reversi/rating.mjs'

// Two games are stored as one code: 3 * (score when moving first) + (score
// when moving second), each 0, 1 or 2 half points.
const code=([first,second])=>3*first+second
const points=n=>Math.floor(n/3)+n%3
const count=bins=>bins.reduce((a,b)=>a+b,0)
export const maxTrials={panel:4000,direct:2000}

export function drawOpponent(key,n,size){
  return createHash('sha256').update(key+'/opponent/'+n).digest()[0]%size
}

// Nine neighbouring pairs against common opponents, the same nine pairs
// directly, and the two highest levels directly against Level 7. A game with
// several board sizes plays all of these on the first one, and repeats the
// direct pairs on every other.
export function newTests({levels,bands,boards=[]}){
  const tests=[],direct=(lower,higher,board)=>
    tests.push({type:'direct',pair:[lower,higher],...(board?{board}:{}),vs:[Array(9).fill(0)]})
  for(let n=1;n<levels.length;n++){
    const band=bands.findIndex(b=>n>=b.first&&n<b.last)
    tests.push({type:'panel',pair:[levels[n-1],levels[n]],band,vs:bands[band].panel.map(()=>Array(81).fill(0))})
  }
  for(let n=1;n<levels.length;n++)direct(levels[n-1],levels[n])
  for(const n of [9,10])direct(levels[6],levels[n-1])
  for(const board of boards.slice(1))for(let n=1;n<levels.length;n++)direct(levels[n-1],levels[n],board)
  return tests
}
// The allowed error is shared by all comparisons of the plan.
export const testCount=plan=>newTests(plan).length

export const testKey=(label,round,{type,pair,board})=>[label,round,type,...pair,...(board?[board]:[])].join('/')
export function taskOf(label,test,round,plan,from,size){
  const {type,pair,band,board}=test
  // Direct games are scored for the higher level.
  return {type,pair:type==='direct'?[pair[1],pair[0]]:pair,panel:plan.bands[band]?.panel,
    key:testKey(label,round,test),limits:plan.limits,from,count:size,...(board?{board}:{})}
}
export function observe({type,vs},row){
  if(type==='direct')vs[0][code(row)]++
  else vs[row[0]][9*code(row[1])+code(row[2])]++
}

// D is the higher level's advantage in one trial, between -1 and 1.
const difference={
  panel:i=>(points(i%9)-points(Math.floor(i/9)))/4,
  direct:i=>points(i)/2-1
}
export const thresholdOf=(round,tests=20)=>tests*2**round/.05

export function report({type,vs},round,tests=20){
  const size=type==='panel'?81:9
  assert.ok(Number.isSafeInteger(round)&&round>=1)
  assert.equal(vs.length,type==='panel'?8:1)
  for(const bins of vs)assert.ok(bins.length===size&&bins.every(k=>Number.isSafeInteger(k)&&k>=0),'Invalid counts')
  const parts=vs.map(bins=>{
    const logs=stakes.map(()=>0)
    let sum=0
    bins.forEach((k,i)=>{
      if(!k)return
      const d=difference[type](i)
      sum+=k*d
      stakes.forEach((stake,j)=>{logs[j]+=k*Math.log1p(stake*d)})
    })
    return {sum,logs}
  })
  const trials=count(vs.map(count)),total=stakes.map((_,j)=>count(parts.map(p=>p.logs[j])))
  const logE=logMean(total)
  // Leaving out each opponent in turn, the rest must still show the gain.
  const minLogE=type==='panel'?Math.min(logE,...parts.map(p=>logMean(total.map((v,j)=>v-p.logs[j])))):logE
  const delta=trials?count(parts.map(p=>p.sum))/trials:0
  const threshold=thresholdOf(round,tests)
  return {trials,games:trials*(type==='panel'?4:2),delta,logE,minLogE,threshold,
    pass:trials<=maxTrials[type]&&delta>0&&vs.every(b=>count(b)>0)&&minLogE>=Math.log(threshold)}
}

export function certify(label,{round,plan,tests}){
  const expected=newTests(plan)
  assert.equal(tests.length,expected.length,'Missing comparisons')
  return tests.map((test,i)=>{
    const {type,pair,band,board}=expected[i],name=type+' '+pair.join(' < ')+(board?' on '+board:'')
    assert.deepEqual([test.type,test.pair,test.band,test.board],[type,pair,band,board],'Unexpected comparison instead of '+name)
    const r=report(test,round,expected.length)
    assert.ok(r.pass,'Not confirmed: '+name)
    if(type==='panel'){
      const draws=test.vs.map(()=>0),key=testKey(label,round,test)
      for(let n=0;n<r.trials;n++)draws[drawOpponent(key,n,draws.length)]++
      assert.deepEqual(test.vs.map(count),draws,'Opponent draws disagree: '+name)
    }
    return {type,pair,...(board?{board}:{}),...r}
  })
}
