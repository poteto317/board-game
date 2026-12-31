import assert from 'node:assert/strict'
import {pilotPlan,pilotTasks,partKey,assemblePilot,bandScores,selectBand,checkPilot} from './pilot.mjs'
import {parallel} from './parallel.mjs'
import {legacy,verifyOrder} from './roster.mjs'

// Raw parts are restartable checkpoints. A fresh run and one resumed
// with a different worker count merge into the same ordered histograms.
export async function collectPilot(jobs,data,checkpoint){
  assert.deepEqual(data.config,pilotPlan,'Pilot conditions changed')
  const missing=pilotTasks(pilotPlan).filter(t=>!data.parts[partKey(t)])
  let n=0
  await parallel(missing,jobs,(answer,i)=>{
    data.parts[partKey(missing[i])]=answer
    checkpoint(data,++n,missing.length)
  })
  return {experiment:pilotPlan,pilot:assemblePilot(legacy.pilot,data.parts)}
}

// Fit equally spaced pilot targets between the anchor margins. The best
// prefix ending at each point must also leave room in the policy parameter:
// a noisy local fluctuation should not put several IDs almost on top of
// each other. Only the fresh confirmation trials can establish a rank.
export function curve(score,from,to,size,low,high){
  const points=[]
  const sign=Math.sign(to-from)
  assert.ok(sign&&size>1&&high>low)
  for(let n=from;(to-n)*sign>=0;n+=16*sign){
    const id='v2-'+n,y=score(id)
    if(y>=low&&y<=high)points.push({id,n,y})
  }
  assert.ok(points.length>=size,'Insufficient pilot candidates')
  const stride=(points.at(-1).n-points[0].n)/(size-1)
  const gap=(high-low)/(size-1)
  let paths=points.map(p=>({...p,cost:(p.y-low)**2,prev:null}))
  for(let k=1;k<size;k++){
    const target=low+gap*k
    paths=points.map(p=>{
      let prev,cost=Infinity
      for(const q of paths){
        if(!q||(p.n-q.n)*sign<(sign>0?96:48)||p.y-q.y<gap*.35)continue
        const spacing=(p.n-q.n)/stride
        const penalty=q.cost+(p.y-q.y-gap)**2+.5*((spacing-1)*gap)**2
        if(penalty<cost){cost=penalty;prev=q}
      }
      return prev?{...p,prev,cost:cost+(p.y-target)**2}:null
    })
  }
  const best=paths.filter(Boolean).sort((a,b)=>a.cost-b.cost)[0]
  assert.ok(best,'Insufficient pilot separation')
  const result=[]
  for(let p=best;p;p=p.prev)result.unshift(p.id)
  return result
}

export function propose({experiment,pilot}){
  assert.deepEqual(experiment,pilotPlan)
  checkPilot(pilot,legacy.pilot)
  const [first,middle,upper]=pilot.map(bandScores)
  const original=legacy.plan.order
  const low=selectBand(original.slice(0,original.indexOf('normal')+1),first,35)
  const mid=curve(middle,0,16384,34,middle('normal')+.03,middle('hard')-.08)
  // Moving down the last interval replaces a 5-ply choice with 9 plies.
  const high=curve(upper,24560,20496,29,upper('hard')+.08,upper('v2-20480')-.04)
  const order=[...low,...mid,'hard',...high,'v2-20480']
  verifyOrder(pilot,order)
  return order
}
