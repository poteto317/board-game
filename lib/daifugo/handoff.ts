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

const drawRules:Rules=['tyrant','raise','satan','black7','zombie','galaxy','tax','pickup']
export type Pickups={any:boolean;pair:boolean;tax:boolean;tyrant:boolean;afterTyrant:boolean}
type Source=Position&{pickups?:Pickups;discard?:number[];used?:number[]}

// The previous pile enters the discard before the first draw. Send only
// availability, never the discard itself or the list of cards used before.
export function pickupFlags(p:Source):Pickups|undefined{
  if(p.pickups)return p.pickups
  const {discard,used}=p
  if(!discard||!used||!drawRules.some(id=>p.rules.includes(id)))return
  const fresh=(c:number)=>!used.includes(c)
  const previous=p.pile?.cards.filter(fresh).length??0
  const count=discard.filter(fresh).length+previous
  const cost=others(p,p.turn).length
  return {any:count>0,pair:count>=2,tax:previous>0,tyrant:count>=cost,afterTyrant:count>cost}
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
