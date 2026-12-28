import type {RandomIndex} from '../daifugo/cards.ts'
import {drawCards,pack,secureIndex,shuffled,validCards} from './cards.ts'
import {bet} from './bet.ts'
import {bigSeat,chips,requireMove,validCount,validMove,type Move,type Round,type Variant} from './model.ts'
import {advance,copyPosition,markDraw,opening,settle} from './progress.ts'

function resume(r:Round,after:number){
  const showdown=advance(r,after,n=>r.deck.splice(0,n))
  if(showdown!==undefined)settle(r,showdown,r.hands)
  return r
}

export type DealOptions={dealer?:number;stack?:number[];deck?:number[]}
export function deal(count:number,variant:Variant,options:DealOptions={}):Round{
  requireMove(validCount(count))
  const {dealer=secureIndex(count),stack=Array(count).fill(chips),deck=shuffled(pack)}=options
  requireMove(validCards(deck)&&deck.length===52&&stack?.length===count)
  const r:Round={...opening(variant,dealer,stack),hands:stack.map(()=>[]),deck:deck.slice(),discard:[]}
  for(let i=0;i<(variant==='holdem'?2:5)*count;i++)r.hands[(dealer+1+i)%count].push(r.deck.shift()!)
  return resume(r,bigSeat(r))
}

export function nextHand(r:Round,random:RandomIndex=secureIndex):Round{
  requireMove(r.result)
  return deal(r.count,r.variant,{dealer:(r.dealer+1)%r.count,deck:shuffled(pack,random),
    stack:r.stack.includes(0)?undefined:r.stack})
}

function exchange(r:Round,move:Move,random:RandomIndex){
  const i=r.turn,hand=r.hands[i]
  requireMove(move.key==='draw'&&move.cards.every(c=>hand.includes(c)))
  if(move.cards.length){
    // Kept on the private round only. A finished table can be the first
    // snapshot a returning player sees after losing their connection.
    r.beforeDraw=r.beforeDraw?.slice()??r.hands.map(()=>null)
    r.beforeDraw[i]=hand
  }
  r.hands[i]=drawCards(r,hand,move.cards,random)
  markDraw(r,move.cards.length)
}

export function step(r:Round,seat:number,move:Move,random:RandomIndex=secureIndex):Round{
  requireMove(!r.result&&seat===r.turn&&validMove(move))
  const next={...copyPosition(r),hands:r.hands.slice(),deck:r.deck.slice(),discard:r.discard.slice()}
  if(r.stage==='draw')exchange(next,move,random)
  else bet(next,move)
  return resume(next,seat)
}
