import type {RandomIndex} from '../daifugo/cards.ts'
import {drawCards,pack,shuffled,value} from './cards.ts'
import {total,type Move} from './model.ts'
import {tiers,split} from './payout.ts'
import {exchangeCards} from './strategy.ts'
import type {View} from './view.ts'

// A fixed stream for repeatable comparisons, never used for actual play.
function stream(seed:number):RandomIndex{
  return size=>{
    seed^=seed<<13
    seed^=seed>>>17
    seed^=seed<<5
    return Math.floor(size*(seed>>>0)/4294967296)
  }
}

export function trialDecks(){
  const next=stream(0x51ed270b)
  return ()=>{
    const seed=next(4294967296)
    // Reserve a full initial shuffle and a possible draw-pile refill.
    // Only alternatives within one trial should see the same stream.
    for(let i=0;i<pack.length*2;i++)next(4294967296)
    return ()=>stream(seed)
  }
}

// Compare the effect on the player's remaining stack from this point on.
// The cost of folding is zero. Chips already paid are in the pot.
export function projection(v:View,move:Move){
  if(move.key==='fold')return {cost:0,refund:0,net:()=>0}
  const target=move.key==='raise'?move.to:v.price
  const paid=v.paid.map((n,i)=>n+(v.folded[i]?0:Math.min(v.stack[i],Math.max(0,target-v.street[i]))))
  const pots=tiers(paid,v.folded).filter(p=>p.eligible.includes(v.seat))
  const cost=paid[v.seat]-v.paid[v.seat]
  const refund=total(pots.filter(p=>p.refund).map(p=>p.amount))
  return {cost,refund,net:(scores:number[])=>total(pots.map(p=>split(p,scores,v.dealer).shares[v.seat]))-cost}
}

// Honor a publicly known count without learning which cards were replaced.
// Prefer the normal CPU's discards, then the lowest cards left in the hand.
function rival(hand:number[],amount?:number){
  const preferred=exchangeCards(hand,'normal')
  if(amount===undefined)return preferred
  const low=hand.filter(c=>!preferred.includes(c)).sort((a,b)=>value(a)-value(b))
  return preferred.concat(low).slice(0,amount)
}

// Bind simulated replacements to the owner's known cards only after
// dealing. Reserving both hands up front would shorten the draw pile.
function bindHand(hands:number[][],v:View){
  const simulated=hands[v.seat]
  const available=simulated.filter(c=>!v.hand.includes(c))
  const received=v.hand.filter(c=>!simulated.includes(c))
  return hands.map((h,i)=>i===v.seat?v.hand:h.map(c=>{
    const index=received.indexOf(c)
    return index<0?c:available[index]
  }))
}

// Every deal is synthetic. Only the owner’s starting cards and their
// pre-action View are inputs, never the real deck or opponents’ hands.
export function sample(v:View,initial:number[],random:RandomIndex,swap?:number[]){
  const after=v.stage==='final'
  const start=after?initial:v.hand
  const hidden=pack.filter(c=>!start.includes(c)&&!v.board.includes(c))
  const deck=shuffled(hidden,random)
  const hands=v.stack.map((_,i)=>i===v.seat?start:deck.splice(0,start.length))
  if(v.variant==='holdem')return {hands,board:v.board.concat(deck.splice(0,5-v.board.length))}

  const pool={deck,discard:[] as number[]}
  const counts=v.log.filter(e=>e.key==='draw')
  for(let j=1;j<=v.count;j++){
    const i=(v.dealer+j)%v.count
    const amount=counts.find(e=>e.seat===i)?.amount
    if(v.folded[i]&&amount===undefined)continue
    const change=i!==v.seat?rival(hands[i],amount):
      after?start.filter(c=>!v.hand.includes(c)):swap??exchangeCards(start,'normal')
    hands[i]=drawCards(pool,hands[i],change,random)
  }
  return {hands:after?bindHand(hands,v):hands,board:[] as number[]}
}
