import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chance} from '../../lib/cpu/reversiProfile.ts'

// A pair is encoded in base 3, black first. Two pairs need only 81 bins.
// Retaining joint counts lets the publication check reconstruct every statistic.
const pairCode=([b,w])=>3*b+w
const points=n=>Math.floor(n/3)+n%3
const count=row=>row.reduce((a,b)=>a+b,0)
function checkRows(rows,n,min=3){
  assert.ok(Array.isArray(rows)&&rows.length>=min)
  for(const bins of rows){
    assert.ok(Array.isArray(bins)&&bins.length===n)
    assert.ok(bins.every(k=>Number.isSafeInteger(k)&&k>=0))
    assert.ok(Number.isSafeInteger(count(bins)))
  }
}

export function pilotScore({vs}){
  checkRows(vs,9)
  const n=count(vs[0])
  assert.ok(n>0&&vs.every(row=>count(row)===n),'Unbalanced pilot')
  return vs.reduce((s,row)=>s+row.reduce((a,k,i)=>a+k*points(i),0),0)/(4*vs.length*n)
}

export function rank(pilot){
  assert.equal(new Set(pilot.map(p=>p.id)).size,pilot.length,'Duplicate strategy')
  return pilot.map(row=>({id:row.id,score:pilotScore(row)}))
    .sort((a,b)=>a.score-b.score||(a.id<b.id?-1:1)).map(r=>r.id)
}

// Greedily fill the widest observed gaps in the pilot. The spacing guard
// avoids spending confirmation games on very similar tuning parameters;
// it never constitutes evidence for a rank.
export function shortlist(pilot,anchors){
  const ids=rank(pilot)
  const scores=new Map(pilot.map(p=>[p.id,pilotScore(p)]))
  const selected=new Set(['easy','normal','hard',...anchors])
  for(const id of selected)assert.ok(scores.has(id),'Missing pilot for '+id)
  while(selected.size<100){
    let best,distance=0
    for(const id of ids){
      const score=scores.get(id)
      if(selected.has(id)||score<=scores.get('easy'))continue
      let gap=Infinity
      const q=chance(id)
      for(const other of selected){
        const d=score-scores.get(other),p=chance(other)
        const upper=Math.max(q,p)
        const spacing=upper<=10000?50:upper<=13500?1500:upper<=20000?750:2000
        if((p!==null&&((q-p)*d<=0||Math.abs(q-p)<spacing))||
          (other==='normal'&&q>10000&&Math.abs(d)<.01)||
          (q>20000&&Math.abs(d)<.014)){
          gap=0;break
        }
        gap=Math.min(gap,Math.abs(d))
      }
      if(gap>distance){distance=gap;best=id}
    }
    assert.ok(best,'Insufficient pilot separation for 100 candidates')
    selected.add(best)
  }
  return planOrder(pilot,[...selected])
}

export function planOrder(pilot,ids){
  assert.equal(ids.length,100)
  const chosen=new Set(ids)
  const order=rank(pilot.filter(r=>chosen.has(r.id)))
  assert.equal(order.length,100)
  order.forEach(chance)
  assert.equal(order[0],'easy')
  assert.ok(order.indexOf('normal')>0&&order.indexOf('hard')>order.indexOf('normal'))
  return order
}

export const stakes=[1/64,1/32,1/16,1/8,1/4,1/2,3/4,15/16]

// Inserting an ID changes ranks. An uninterrupted ordered pair keeps its
// original trial stream, even if its displayed level moves in a later round.
function streamIndex(plan,index,round){
  if(round===plan.round)return index
  const first=plan.previous[round-1]
  const original=first.indexOf(plan.order[index])
  assert.ok(original>=0&&first[original+1]===plan.order[index+1])
  return original
}

export function trialKey(plan,index,round){
  return plan.seed+'/verify/'+round+'/'+streamIndex(plan,index,round)
}

export function drawOpponent(key,n,size){
  return createHash('sha256').update(key+'/opponent/'+n).digest()[0]%size
}

function checkDraws(plan,index,edge,trials){
  const key=trialKey(plan,index,edge.round)
  const totals=plan.panel.map(()=>0)
  for(let n=0;n<trials;n++)totals[drawOpponent(key,n,totals.length)]++
  assert.deepEqual(edge.vs.map(count),totals,'Opponent draws disagree at level '+(index+2))
}

export function newEdge(plan,index){
  assert.ok(Number.isInteger(index)&&index>=0&&index<99)
  const {panel,limits,seed,order}=plan
  const pair=order.slice(index,index+2)
  let round=plan.round
  while(round>1){
    const old=plan.previous?.[round-2]
    const at=old?.indexOf(pair[0])??-1
    if(at<0||old[at+1]!==pair[1])break
    round--
  }
  return {pair,round,conditions:JSON.stringify([seed,panel,limits]),
    vs:panel.map(()=>Array(81).fill(0))}
}

export function observe(edge,opponent,lower,upper){
  edge.vs[opponent][9*pairCode(lower)+pairCode(upper)]++
}

export function merge(target,addition){
  assert.equal(target.vs.length,addition.vs.length)
  for(const [i,bins] of target.vs.entries()){
    assert.equal(bins.length,addition.vs[i].length)
    for(let j=0;j<bins.length;j++)bins[j]+=addition.vs[i][j]
  }
}

function tally(result,pair,k){
  const labels=['loss','draw','win']
  result[labels[Math.floor(pair/3)]]+=k
  result[labels[pair%3]]+=k
}

export function logMean(logs){
  const top=Math.max(...logs)
  return top+Math.log(logs.reduce((s,x)=>s+Math.exp(x-top),0)/stakes.length)
}

// One trial, not four independent samples. Under the null each factor
// (1 + lambda * D) is nonnegative and has conditional expectation <= 1.
// Log space keeps the mixture finite for arbitrarily convincing results.
export function report(edge){
  const {vs,round}=edge
  checkRows(vs,81)
  assert.ok(Number.isSafeInteger(round)&&round>=1)
  const lower={win:0,draw:0,loss:0},upper={...lower}
  const logs=stakes.map(()=>0)
  const contributions=[]
  let trials=0
  const differences=vs.map(bins=>{
    let sum=0
    const partial=stakes.map(()=>0)
    bins.forEach((k,i)=>{
      if(!k)return
      const a=Math.floor(i/9),b=i%9,d=(points(b)-points(a))/4
      tally(lower,a,k);tally(upper,b,k)
      sum+=k*d;trials+=k
      stakes.forEach((stake,j)=>{partial[j]+=k*Math.log1p(stake*d)})
    })
    contributions.push(partial)
    partial.forEach((x,j)=>{logs[j]+=x})
    return sum
  })
  const logE=logMean(logs)
  // If at most one opponent benefits, one of these subpanels has mean <= 0.
  // Requiring *all* of them to reject controls that union null at the same level.
  const minLogE=Math.min(logE,...contributions.map(row=>logMean(logs.map((v,i)=>v-row[i]))))
  const threshold=(edge.kind==='compare'?100:99)*2**round/.05
  const delta=trials?count(differences)/trials:0
  const improved=differences.filter(d=>d>0).length
  const pass=delta>0&&improved>=2&&vs.every(bins=>count(bins)>0)&&minLogE>=Math.log(threshold)
  return {lower,upper,trials,games:trials*4,delta,improved,logE,minLogE,threshold,pass}
}

export function certify(plan,pilot,edges,pilotHistory=[]){
  const {panel,order,limits}=plan
  assert.ok(panel.length>=3&&new Set(panel).size===panel.length)
  assert.ok(panel.length<=256&&256%panel.length===0)
  panel.forEach(chance)
  for(const id of ['normal','hard'])assert.ok(Number.isSafeInteger(limits[id])&&limits[id]>0)
  assert.ok(Number.isSafeInteger(plan.round)&&plan.round>=1&&plan.round===(plan.previous?.length??0)+1)
  assert.ok(plan.seed&&pilot.every(p=>p.vs.length===panel.length))
  assert.ok(Array.isArray(pilotHistory)&&pilotHistory.length===plan.round-1)
  for(const [i,previous] of (plan.previous??[]).entries()){
    const rows=pilotHistory[i]
    assert.ok(Array.isArray(rows)&&rows.length===100&&rows.every(r=>r.vs.length===panel.length))
    assert.deepEqual(previous,planOrder(rows,previous))
  }
  assert.deepEqual(order,planOrder(pilot,order))
  assert.equal(edges.length,99)
  edges.forEach((edge,i)=>{
    const expected=newEdge(plan,i)
    assert.deepEqual(edge.pair,expected.pair)
    assert.equal(edge.conditions,expected.conditions)
    assert.equal(edge.round,expected.round)
    assert.equal(edge.vs.length,panel.length)
    const {pass,trials}=report(edge)
    assert.ok(pass,'Unconfirmed rank '+(i+2))
    checkDraws(plan,i,edge,trials)
  })
  return order
}

// A single direct opponent has no leave-one-out tests. The two colours
// form one observation, D = 2 * score - 1, again within [-1, 1].
export function championReport({vs,round}){
  assert.equal(vs.length,1)
  checkRows(vs,9,1)
  assert.ok(Number.isSafeInteger(round)&&round>=3)
  const trials=count(vs[0]),totals={win:0,draw:0,loss:0}
  const logs=stakes.map(()=>0)
  vs[0].forEach((k,i)=>{
    tally(totals,i,k)
    const d=points(i)/2-1
    stakes.forEach((stake,j)=>{logs[j]+=k*Math.log1p(stake*d)})
  })
  const score=trials?(totals.win+totals.draw/2)/(2*trials):0
  const logE=logMean(logs),threshold=100*2**round/.05
  const pass=score>.5&&logE>=Math.log(threshold)
  return {...totals,trials,games:2*trials,score,logE,threshold,pass}
}
