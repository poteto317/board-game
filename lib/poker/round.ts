import type {RandomIndex} from '../daifugo/cards.ts'
import {drawCards,pack,secureIndex,shuffled,validCards} from './cards.ts'
import {best} from './hand.ts'
import {award} from './payout.ts'
import {bet,contribute} from './bet.ts'
import {big,bigSeat,chips,maxSeats,requireMove,small,smallSeat,total,validCount,validMove,validVariant,
  type Move,type Round,type Stage,type Variant} from './model.ts'

export type DealOptions={dealer?:number;stack?:number[];deck?:number[]}
export function deal(count:number,variant:Variant,options:DealOptions={}):Round{
  requireMove(validCount(count)&&validVariant(variant))
  const {dealer=secureIndex(count),stack=Array(count).fill(chips),deck=shuffled(pack)}=options
  requireMove(Number.isInteger(dealer)&&dealer>=0&&dealer<count)
  requireMove(validCards(deck)&&deck.length===52)
  requireMove(Array.isArray(stack)&&stack.length===count&&Array.from(stack).every(n=>Number.isInteger(n)&&n>0)&&
    total(stack)<=chips*maxSeats)
  const r:Round={count,variant,dealer,turn:-1,stage:'preflop',
    hands:stack.map(()=>[]),deck:deck.slice(),discard:[],board:[],
    start:stack.slice(),stack:stack.slice(),paid:stack.map(()=>0),street:stack.map(()=>0),
    price:big,lastRaise:big,acted:stack.map(()=>null),folded:stack.map(()=>false),exchanged:stack.map(()=>false),log:[]}
  const sb=smallSeat(r),bb=bigSeat(r)
  for(let i=0;i<(variant==='holdem'?2:5)*count;i++)r.hands[(dealer+1+i)%count].push(r.deck.shift()!)
  contribute(r,sb,Math.min(small,r.stack[sb]),'sb')
  contribute(r,bb,Math.min(big,r.stack[bb]),'bb')
  return advance(r,bb)
}

export function nextHand(r:Round,random:RandomIndex=secureIndex):Round{
  requireMove(r.result)
  return deal(r.count,r.variant,{dealer:(r.dealer+1)%r.count,deck:shuffled(pack,random),
    stack:r.stack.includes(0)?undefined:r.stack})
}

function finish(r:Round,showdown:boolean){
  const scores=r.hands.map((h,i)=>showdown&&!r.folded[i]?best(r.board.concat(h)).score:0)
  const payment=award(r.paid,r.folded,scores,r.dealer)
  const delta=payment.won.map((amount,i)=>amount-r.paid[i])
  r.result={...payment,delta,showdown}
  r.stack=r.start.map((n,i)=>n+delta[i])
  r.stage='done'
  r.turn=-1
  return r
}

const nextStreet:Partial<Record<Stage,Stage>>={preflop:'flop',flop:'turn',turn:'river',draw:'final'}
function startStreet(r:Round){
  const next=r.stage==='preflop'&&r.variant==='draw'?'draw':nextStreet[r.stage]
  if(!next)return false
  r.stage=next
  r.price=0
  r.lastRaise=big
  r.street.fill(0)
  r.acted.fill(null)
  if(r.variant==='holdem')r.board.push(...r.deck.splice(0,next==='flop'?3:1))
  return true
}

// Skip closed betting rounds, but never skip a live player's draw. A
// blind or all-in can end the betting before the first voluntary action.
function advance(r:Round,after:number):Round{
  const live=r.folded.flatMap((out,i)=>out?[]:[i])
  if(live.length===1)return finish(r,false)
  const active=live.filter(i=>r.stack[i]>0)
  do{
    const drawing=r.stage==='draw'
    if(active.length<2)r.price=Math.max(...live.map(i=>r.street[i]))
    for(let step=1;step<=r.count;step++){
      const i=(after+step)%r.count
      if(r.folded[i])continue
      if(drawing?!r.exchanged[i]:r.stack[i]>0&&(r.street[i]<r.price||active.length>1&&r.acted[i]===null)){
        r.turn=i
        return r
      }
    }
    after=r.dealer
  }while(startStreet(r))
  return finish(r,true)
}

function exchange(r:Round,move:Move,random:RandomIndex){
  const i=r.turn,hand=r.hands[i]
  requireMove(move.key==='draw'&&move.cards.every(c=>hand.includes(c)))
  const amount=move.cards.length
  r.hands[i]=drawCards(r,hand,move.cards,random)
  r.exchanged[i]=true
  r.log.push({seat:i,stage:r.stage,key:'draw',amount,to:0,allIn:false})
}

export function step(r:Round,seat:number,move:Move,random:RandomIndex=secureIndex):Round{
  requireMove(!r.result&&seat===r.turn&&validMove(move))
  const next:Round={...r,hands:r.hands.slice(),deck:r.deck.slice(),discard:r.discard.slice(),
    board:r.board.slice(),stack:r.stack.slice(),paid:r.paid.slice(),street:r.street.slice(),
    acted:r.acted.slice(),folded:r.folded.slice(),exchanged:r.exchanged.slice(),log:r.log.slice()}
  if(r.stage==='draw')exchange(next,move,random)
  else bet(next,move)
  return advance(next,seat)
}
