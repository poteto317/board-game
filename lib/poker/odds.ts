import type {RandomIndex} from '../daifugo/cards.ts'
import {drawCards,pack,refill,shuffled,value} from './cards.ts'
import {requireMove,total,type Entry,type Move} from './model.ts'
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
function rival(hand:number[],amount?:number,recycled?:number[]){
  const preferred=exchangeCards(hand,'normal')
  if(amount===undefined)return preferred
  const low=hand.filter(c=>!preferred.includes(c)).sort((a,b)=>value(a)-value(b))
  const forced=recycled?hand.filter(c=>recycled.includes(c)):[]
  return [...new Set([...forced,...preferred,...low])].slice(0,amount)
}

// Swap known cards into their physical slots before opponents make
// decisions. Removing them outright would cause an early refill.
function place(deck:number[],cards:number[],slots:number[]){
  for(const [i,card] of cards.entries()){
    const from=deck.indexOf(card),to=slots[i]
    requireMove(from>=0&&to>=0&&to<deck.length)
    deck[from]=deck[to]
    deck[to]=card
  }
}

function reserve(v:View,initial:number[],deck:number[],draws:Entry[],random:RandomIndex){
  const received=v.hand.filter(c=>!initial.includes(c))
  if(!received.length)return
  const stock=pack.length-5*v.count,offset=deck.length-stock
  const owner=draws.findIndex(e=>e.seat===v.seat)
  const sources:number[]=[]
  for(const [index,{seat,amount}] of draws.entries()){
    const used=sources.length
    if(used+amount>stock){
      // A refill can return earlier discards as well as untouched stock.
      // Assign the known cards only to those sources, respecting each
      // prior player's public discard count. The rest remain unknown.
      for(let n=used;n<stock;n++)sources.push(offset+n)
      place(deck,received,shuffled(sources,random))
      const skip=total(draws.slice(index,owner).map(e=>e.amount))
      return {seat,received,slots:received.map((_,n)=>skip+n)}
    }
    if(index===owner){
      place(deck,received,received.map((_,n)=>offset+used+n))
      return
    }
    const handOffset=(seat<v.seat?seat:seat-1)*5
    for(let n=0;n<amount;n++)sources.push(handOffset+n)
  }
}

// Every deal is synthetic. Only the owner’s starting cards and their
// pre-action View are inputs, never the real deck or opponents’ hands.
export function sample(v:View,initial:number[],random:RandomIndex,swap?:number[]){
  const after=v.stage==='final'
  const start=after?initial:v.hand
  const hidden=pack.filter(c=>!start.includes(c)&&!v.board.includes(c))
  const deck=shuffled(hidden,random)
  const counts=v.variant==='draw'?v.log.filter(e=>e.key==='draw'):[]
  const recycle=after?reserve(v,start,deck,counts,random):undefined
  const hands=v.stack.map((_,i)=>i===v.seat?start:deck.splice(0,start.length))
  if(v.variant==='holdem')return {hands,board:v.board.concat(deck.splice(0,5-v.board.length))}

  const pool={deck,discard:[] as number[]}
  for(let j=1;j<=v.count;j++){
    const i=(v.dealer+j)%v.count
    const amount=counts.find(e=>e.seat===i)?.amount
    if(v.folded[i]&&amount===undefined)continue
    if(recycle?.seat===i){
      refill(pool,random)
      place(pool.deck,recycle.received,recycle.slots)
    }
    const change=i!==v.seat?rival(hands[i],amount,recycle?.received):
      after?start.filter(c=>!v.hand.includes(c)):swap??exchangeCards(start,'normal')
    hands[i]=drawCards(pool,hands[i],change,random)
  }
  return {hands,board:[] as number[]}
}
