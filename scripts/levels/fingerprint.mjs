import {levels} from '../../lib/cpu/level.ts'
import {trialRandom} from './match.mjs'
import {hash} from './plan.mjs'

// Describe what each strategy actually does. Tidying the code keeps the
// fingerprint, while any change to a choice, value or node count alters it.
// The random keys and the order of the rows are part of published plans.
export function fingerprint({positions,stages,search,decideMove,limits}){
  const rows=[]
  for(const [i,pos] of positions.entries()){
    stages.forEach((stage,s)=>{
      const d=search(pos,stage,{random:trialRandom('fingerprint',i,0)(s,0)})
      rows.push([d.move,d.method,d.reply,d.depth,d.nodes,d.value])
    })
    for(const id of levels){
      const d=decideMove(pos,id,trialRandom('fingerprint',i,1)(0,0),limits)
      rows.push([d.move,d.method,d.reply])
    }
  }
  return hash(rows)
}
