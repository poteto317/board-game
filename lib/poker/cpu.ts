import type {Level} from '../cpu/level.ts'
import type {RandomIndex} from '../daifugo/cards.ts'
import {legal} from './bet.ts'
import {big,requireMove,total,type Move} from './model.ts'
import {estimate,exchangeCards} from './strategy.ts'
import type {View} from './view.ts'

const randomChoice:RandomIndex=n=>Math.floor(Math.random()*n)
function choose(v:View,level:Level,odds:ReturnType<typeof estimate>|null,rng:RandomIndex):Move{
  if(v.stage==='draw')return {key:'draw',cards:exchangeCards(v.hand,level)}
  const {canRaise,min,max,call}=legal(v)
  const active=v.folded.filter(out=>!out).length
  const flat:Move=call?{key:'call'}:{key:'check'}
  const pot=total(v.paid)
  if(!odds){
    if(canRaise&&rng(12)===0)return {key:'raise',to:min}
    if(call>big&&rng(3)===0)return {key:'fold'}
    return flat
  }
  const strong=level==='hard'
  const {equity,even,contested}=odds
  const opening=v.stage==='preflop'&&v.price===big
  const cost=opening?Math.min(call/contested,.72/active):call/contested
  if(call&&equity<(strong?1:.76)*cost)return {key:'fold'}
  const repeated=v.acted[v.turn]!==null
  const target=repeated ? .77:even+(strong ? .14:.21)
  if(canRaise&&equity>=target){
    const extra=strong?Math.ceil((pot+call)*(equity>.72 ? .78:.5)):big
    return {key:'raise',to:Math.min(max,Math.max(min,v.price+extra))}
  }
  return flat
}
export function decide(v:View,level:Level,rng:RandomIndex=randomChoice){
  requireMove(v.turn>=0&&v.seat===v.turn&&v.hand.length>0)
  const samples=v.stage==='draw'||level==='easy'?0:level==='hard'?96:28
  const odds=samples?estimate(v,rng,samples):null
  const move=choose(v,level,odds,rng)
  return {move,samples,equity:odds?.equity??0}
}
