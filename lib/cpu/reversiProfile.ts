import type {Level,Strength} from './level.ts'

import {interval,stages} from './reversiStages.ts'

export function masterIndex(id:string){
  const n=Number(id.slice(3))
  if(!Number.isInteger(n)||n<0||n>=stages.length*interval||id!=='v2-'+n)
    throw RangeError('Unknown master policy: '+id)
  return n
}

// The experiment can try other parameters, but the app also requires a previously published ID.
export function profileRate(id:string){
  const n=Number(id.slice(3))
  if(!Number.isInteger(n)||n<1||n>30000||id!=='v1-'+n)throw RangeError('Unknown Reversi policy: '+id)
  return n
}

// The classic beginner always uses the first policy. The other two
// original opponents use their own search with its normal time budget.
export function chance(id:string){
  if(id==='easy')return 0
  if(id==='normal'||id==='hard')return null
  return profileRate(id)
}

// The old category is retained for older clients and bot colours. An ID
// describes the strategy itself, never its position in a particular ranking.
export function profileStrength(id:string):Strength{
  if(id==='easy'||id==='normal'||id==='hard')return {level:id}
  if(id.startsWith('v2-')){
    masterIndex(id)
    return {level:'hard',reversiId:id}
  }
  const chance=profileRate(id)
  const level:Level=chance<5000?'easy':chance<15000?'normal':'hard'
  return {level,reversiId:id}
}
