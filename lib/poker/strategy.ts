import type {Level} from '../cpu/level.ts'
import {suit,type RandomIndex} from '../daifugo/cards.ts'
import {drawCards,pack,shuffled,value} from './cards.ts'
import {best} from './hand.ts'
import {total} from './model.ts'
import {split,tiers} from './payout.ts'
import type {View} from './view.ts'

// Return the actual cards to replace, in hand order. Never break a
// made straight, flush, full house or four of a kind.
export function exchangeCards(cards:number[],level:Level){
  const h=best(cards)
  if(h.category>=4)return []
  if(h.category>0){
    const keep=h.cards.slice(0,h.category===1?2:h.category===2?4:3)
    return cards.filter(c=>!keep.includes(c))
  }
  if(level!=='easy'){
    for(let s=0;s<4;s++){
      const other=cards.filter(c=>suit(c)!==s)
      if(other.length===1)return other
    }
    for(let hi=14;hi>=5;hi--){
      const other=cards.filter(c=>!(hi===5&&value(c)===14)&&(value(c)>hi||value(c)<hi-4))
      if(other.length===1)return other
    }
  }
  const keep=level==='easy'?h.cards.slice(0,3):h.cards.filter(c=>value(c)>=12)
  return cards.filter(c=>!keep.includes(c))
}

// Simulate only from known cards. The actual shuffled deck, folded hands
// and opponents' private cards are not part of the CPU interface.
export function estimate(v:View,random:RandomIndex,samples:number){
  const hidden=pack.filter(c=>!v.board.includes(c)&&!v.hand.includes(c))
  const others=v.folded.flatMap((out,i)=>out||i===v.seat?[]:[i])
  // Compare a call against the pots this seat can actually contest.
  // Model the other live seats calling up to their stack limits too.
  const paid=v.paid.map((n,i)=>n+(v.folded[i]?0:Math.min(v.stack[i],Math.max(0,v.price-v.street[i]))))
  const pots=tiers(paid,v.folded).filter(p=>!p.refund&&p.eligible.includes(v.seat))
  const contested=total(pots.map(p=>p.amount))
  const scores=paid.map(()=>0)
  const collect=()=>total(pots.map(p=>split(p,scores,v.dealer).shares[v.seat]))
  const even=collect()/contested
  const swap=v.variant==='draw'&&v.stage==='preflop'?exchangeCards(v.hand,'normal'):[]
  let share=0
  for(let trial=0;trial<samples;trial++){
    const pile=shuffled(hidden,random)
    const board=v.variant==='holdem'?v.board.concat(pile.splice(0,5-v.board.length)):[]
    // Reserve every rival's hand first. Six players drawing heavily
    // can exhaust the pile before the last seat would have been dealt.
    const rivals=others.map(()=>pile.splice(0,v.hand.length))
    const pool={deck:pile,discard:[] as number[]}
    const mine=best(board.concat(swap.length?drawCards(pool,v.hand,swap,random):v.hand))
    scores[v.seat]=mine.score
    for(const [j,seat] of others.entries()){
      const cards=rivals[j]
      const final=v.variant==='draw'?drawCards(pool,cards,exchangeCards(cards,'normal'),random):cards
      scores[seat]=best(board.concat(final)).score
    }
    share+=collect()
  }
  return {equity:share/(samples*contested),even,contested}
}
