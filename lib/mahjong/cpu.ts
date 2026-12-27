import type {Level} from '../cpu/level.ts'
import type {Option} from './actions.ts'
import {assess,discardPlan,special} from './advice.ts'
import type {View} from './view.ts'

export const methods=['win','meld','pass','forced','random','shape','width','safe','riichi'] as const
export type Method=typeof methods[number]
export type Decision={option:Option;method:Method}
// Keep the alternatives separate from sampling so a resumed lesson can
// validate an actual decision without drawing a new random number.
function alternatives(v:View,level:Level):{best:Decision;lottery:Option[]}{
  if(!v.options.length)throw new Error('手番外です')
  const o=special(v)
  if(o)return {best:{option:o,method:o.type==='ron'||o.type==='tsumo'?'win':o.type==='pass'?'pass':'meld'},lottery:[]}
  const rows=assess(v,level==='hard'?'best':'shape')
  if(rows.length===1&&!rows[0].ready)return {best:{option:rows[0].option,method:'forced'},lottery:[]}
  const lottery=level==='easy'&&rows.length>1?rows.map(c=>c.option):[]
  const {best:c,defend}=level==='hard'?discardPlan(rows):{best:rows[0],defend:false}
  if(c.ready)return {best:{option:c.ready,method:'riichi'},lottery}
  const method=defend?'safe':level==='hard'?'width':'shape'
  return {best:{option:c.option,method},lottery}
}
export function decide(v:View,level:Level,random:()=>number=Math.random):Decision{
  const {best,lottery}=alternatives(v,level)
  if(lottery.length&&random()<.32)return {option:lottery[Math.floor(random()*lottery.length)],method:'random'}
  return best
}
export function matchesDecision(v:View,level:Level,key:string,method?:Method){
  const {best,lottery}=alternatives(v,level)
  return method==='random'?lottery.some(o=>o.key===key):best.method===method&&best.option.key===key
}
