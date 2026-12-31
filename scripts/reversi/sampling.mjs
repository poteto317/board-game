import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {masterIndex} from '../../lib/cpu/reversiProfile.ts'
import {interval} from '../../lib/cpu/reversiStages.ts'

const plies=60
const total=BigInt(interval)**60n
const choose=[1n]
for(let k=1;k<=plies;k++)choose.push(choose[k-1]*BigInt(61-k)/BigInt(k))

function weights(n){
  assert.ok(Number.isInteger(n)&&n>=0&&n<=interval)
  return choose.map((c,k)=>c*BigInt(n)**BigInt(k)*BigInt(interval-n)**BigInt(plies-k))
}

export const distribution=n=>weights(n).map(w=>Number(w)/Number(total))

// Generate independent blocks for each use, so a rejected draw cannot
// consume the next trial's randomness. All integer ranges are unbiased.
function stream(key,index,seat,use){
  let block=0
  return size=>createHash('shake256',{outputLength:size})
    .update(JSON.stringify([key,'schedule',index,seat,use,block++])).digest()
}

function drawBelow(bound,next){
  const bits=bound.toString(2).length
  const size=Math.ceil(bits/8)
  for(;;){
    const buf=next(size)
    buf[0]&=255>>>(size*8-bits)
    const n=BigInt('0x'+buf.toString('hex'))
    if(n<bound)return n
  }
}

function permutation(key,index,seat){
  const rank=Uint8Array.from({length:plies},(_,i)=>i)
  const next=stream(key,index,seat,'permutation')
  let buf=next(96),at=0
  for(let i=plies;i>1;i--){
    let v
    do{
      if(at===buf.length){buf=next(96);at=0}
      v=buf[at++]
    }while(v>=256-256%i)
    const j=v%i,t=rank[i-1]
    rank[i-1]=rank[j]
    rank[j]=t
  }
  return rank
}

const tickets=(ranks,k)=>ranks.map(r=>Number(r<k))
export function stratum(key,index,k){
  assert.ok(Number.isInteger(k)&&k>=0&&k<=plies)
  return [0,1].map(seat=>tickets(permutation(key,index,seat),k))
}

function quantile(weights,n){
  for(let k=0;k<=plies;k++){
    if(n<weights[k])return k
    n-=weights[k]
  }
  throw Error('Missing binomial mass')
}

// Conditional on K alternate tickets in 60 draws, every subset of K plies
// has the same probability. Unused tickets (opponent turns, passes and early
// endings) can simply be ignored. Removing the common mass multiplies the
// difference of expected scores by 1/B, independently of the opponent.
export function contrast(low,high){
  assert.notEqual(low,high)
  const ordinary={mass:1,draw:()=>[undefined,undefined]}
  if(![low,high].every(id=>id.startsWith('v2-')))return ordinary
  const [a,b]=[low,high].map(masterIndex)
  const base=Math.floor(Math.min(a,b)/interval)*interval
  if(Math.max(a,b)>base+interval)return ordinary
  const x=weights(a-base),y=weights(b-base)
  const lower=x.map((w,i)=>w>y[i]?w-y[i]:0n)
  const upper=y.map((w,i)=>w>x[i]?w-x[i]:0n)
  const sum=row=>row.reduce((s,v)=>s+v,0n)
  const mass=sum(lower)
  assert.ok(mass>0n&&sum(upper)===mass)
  const normalize=row=>row.map(w=>Number(w)/Number(mass))
  return {
    mass:Number(mass)/Number(total),lower:normalize(lower),upper:normalize(upper),
    draw(key,index){
      const schedules=[[],[]]
      for(let seat=0;seat<2;seat++){
        const n=drawBelow(mass,stream(key,index,seat,'quantile'))
        const ranks=permutation(key,index,seat)
        schedules[0].push(tickets(ranks,quantile(lower,n)))
        schedules[1].push(tickets(ranks,quantile(upper,n)))
      }
      return schedules
    }
  }
}
