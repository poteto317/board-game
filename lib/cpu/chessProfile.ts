import type {Strength} from './level.ts'
import {chessStages,interval} from './chessStages.ts'

// c1-N: the whole thousands pick a stage and the rest is how often, in
// thousandths, the next stage plays instead. The last stage has no next.
export function profileIndex(id:string){
  const n=Number(id.slice(3))
  if(!Number.isInteger(n)||n<0||n>(chessStages.length-1)*interval||id!=='c1-'+n)
    throw RangeError('Unknown chess policy: '+id)
  return n
}

// Older clients and the bot colours only know the three original levels.
// The category belongs to the strategy, not to its place in a ranking.
export function profileStrength(id:string):Strength{
  if(id==='easy'||id==='normal'||id==='hard')return {level:id}
  return {level:chessStages[Math.floor(profileIndex(id)/interval)].level,chessId:id}
}
