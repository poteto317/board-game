import {effectCount,type Play,type Position} from './model.ts'
import {others} from './ranks.ts'
import type {Rule,Rules} from './rules.ts'

type Release='give'|'sevenTrash'|'trash'
const order:Release[]=['give','sevenTrash','trash']
export function releaseFoul(rules:Rules,kind:Release):Rule|undefined{
  if(kind==='give'&&rules.includes('fGive'))return 'fGive'
  if(kind==='trash'&&rules.includes('fTrash'))return 'fTrash'
}
export function releases(p:Position,x:Play,effects:Rules){
  return order.filter(kind=>effects.includes(kind)).map(kind=>({
    kind,count:effectCount(p,x,kind==='trash'?10:7),foul:releaseFoul(p.rules,kind)
  }))
}

// Process one request at a time. An empty hand ends the chain, so only
// the operation that removes the very last card can cause a penalty.
function releaseOutcome(jobs:ReturnType<typeof releases>,remaining:number){
  let left=remaining
  for(const job of jobs){
    if(!left)break
    left-=Math.min(job.count,left)
    if(!left)return {removed:remaining,foul:job.foul}
  }
  return {removed:remaining-left,foul:undefined}
}

// The old pile will be in the discard before the forced draw. Clients
// only need the yes/no answer, never the pool or its recovery history.
export function tyrantReady(p:Position&{tyrantReady?:boolean;discard?:number[];used?:number[]}){
  if(p.tyrantReady!==undefined)return p.tyrantReady
  const {discard,used}=p
  if(!discard||!used)return false
  const pool=[...discard,...p.pile?.cards??[]].filter(c=>!used.includes(c))
  return pool.length>=others(p,p.turn).length
}

// Only the public card counts determine how many cards can be taken.
// In particular, DEATH can empty a seat before a simultaneous theft.
export function forcedTransfers(p:Position,counts:number[],effects:Rules){
  const transfers:{seat:number;count:number;take:boolean}[]=[]
  const targets=others(p,p.turn)
  const left=counts.slice()
  for(const kind of ['death','mary','thief'] as const){
    if(!effects.includes(kind))continue
    const take=kind==='thief'
    const limit=kind==='mary'||take&&p.previous.at(-1)===p.turn?2:1
    for(const seat of take?targets.slice(0,1):targets){
      const count=Math.min(left[seat],limit)
      if(count)transfers.push({seat,count,take})
      left[seat]-=count
    }
  }
  return transfers
}

type EffectPlan={effects:Rules;reverse:boolean;instant?:Rule;foul?:Rule;releases:ReturnType<typeof releases>}

export function forecast(p:Position&{counts:number[]},x:Play,fx:EffectPlan){
  let left=p.counts[p.turn]-x.cards.length
  if(fx.effects.includes('thief')){
    const table=fx.reverse?{...p,direction:-p.direction}:p
    for(const t of forcedTransfers(table,p.counts,fx.effects))if(t.take)left+=t.count
  }
  const outcome=releaseOutcome(fx.releases,left)
  const foul=fx.instant?undefined:left?outcome.foul:fx.foul
  return {left,removed:outcome.removed,foul}
}
