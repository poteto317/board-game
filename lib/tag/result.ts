import {levels,type Level} from '../cpu/level.ts'
import type {Finish} from '../results.ts'
import type {Entry} from '../player/identity.ts'
import {actorIds,courseIds,seconds,type ActorId,type Options} from './catalog.ts'

export type TagResult=Finish&Options&{level:Level|'online';actor:ActorId;players:number;tags:number;won:boolean}
export const tagPrefix='banbiyori-tag-v1-'

export function valid(r:TagResult){
  return !!r&&typeof r.id==='string'&&/^[a-f0-9]{32}$/.test(r.id)&&
    Number.isSafeInteger(r.at)&&r.at>0&&r.at<=8640000000000000&&
    (r.level==='online'||levels.includes(r.level))&&actorIds.includes(r.actor)&&courseIds.includes(r.course)&&
    seconds.includes(r.seconds)&&Number.isInteger(r.players)&&r.players>=2&&r.players<=4&&
    Number.isInteger(r.tags)&&r.tags>=0&&r.tags<=Math.ceil(r.seconds/1.2)&&
    typeof r.won==='boolean'&&Object.keys(r).length===9
}
export function parse(raw:string|null){
  if(!raw||raw.length>512)return
  try{
    const r:TagResult=JSON.parse(raw)
    if(valid(r))return r
  }catch{}
}
export function validTagEntry(e:Entry){
  const r=e.revision===0&&parse(e.value)
  return !!r&&e.key===tagPrefix+r.id
}
