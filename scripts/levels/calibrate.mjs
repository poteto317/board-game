import {mkdirSync,writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {dirname} from 'node:path'
import {duel} from './match.mjs'

export const median=list=>list.toSorted((a,b)=>a-b)[Math.floor(list.length/2)]
const count=(rows,key)=>Object.fromEntries(Object.entries(Object.groupBy(rows,key)).map(([k,l])=>[k,l.length]))

// Only a move that ran out of time shows how much work the time allows. A
// finished search would look like a slower machine.
export const readings=(rows,id)=>rows.filter(r=>r.id===id&&r.expired).map(r=>r.checks)

// Measure the original CPUs with their real clock, one game at a time on an
// otherwise idle machine. Matches then replay the median number of checks.
// Write elsewhere first: new limits change the plan and need a new round.
export function calibrate({player,opponent,file,enough,limitsOf}){
  if(!file)throw Error('Give the output file, for example work/clock.json')
  mkdirSync(dirname(file),{recursive:true})
  const rows=[]
  for(let i=0;!enough(rows,i);i++)duel(player,'hard',opponent,player.label+'/clock',i,undefined,r=>rows.push(r))
  const summary=id=>{
    const moves=rows.filter(r=>r.id===id)
    return {moves:moves.length,stopped:readings(rows,id).length,depths:count(moves,r=>r.depth)}
  }
  const data={
    env:{node:process.version,arch:process.arch,platform:process.platform,cpu:cpus()[0].model},
    limits:limitsOf(median(readings(rows,'hard'))),
    ...Object.fromEntries([...new Set(['hard',opponent])].map(id=>[id,summary(id)]))
  }
  writeFileSync(file,JSON.stringify(data,null,2)+'\n')
  console.log(data)
}
