import {best} from './hand.ts'
import {award} from './payout.ts'
import {contribute} from './bet.ts'
import {big,bigSeat,chips,maxSeats,requireMove,small,smallSeat,total,validCount,validVariant,
  type Position,type Stage,type Variant} from './model.ts'

// Only public information belongs in the shared state machine. Live play
// and the replay supply a different source for newly exposed cards.
export function opening(variant:Variant,dealer:number,stack:number[]):Position{
  requireMove(Array.isArray(stack))
  const count=stack.length
  requireMove(validCount(count)&&validVariant(variant)&&Number.isInteger(dealer)&&dealer>=0&&dealer<count)
  requireMove(Array.from(stack).every(n=>Number.isInteger(n)&&n>0)&&total(stack)<=chips*maxSeats)
  const r:Position={count,variant,dealer,turn:-1,stage:'preflop',board:[],
    start:stack.slice(),stack:stack.slice(),paid:stack.map(()=>0),street:stack.map(()=>0),
    price:big,lastRaise:big,acted:stack.map(()=>null),folded:stack.map(()=>false),exchanged:stack.map(()=>false),log:[]}
  const sb=smallSeat(r),bb=bigSeat(r)
  contribute(r,sb,Math.min(small,r.stack[sb]),'sb')
  contribute(r,bb,Math.min(big,r.stack[bb]),'bb')
  return r
}

export function copyPosition<T extends Position>(r:T):T{
  return {...r,board:r.board.slice(),stack:r.stack.slice(),paid:r.paid.slice(),street:r.street.slice(),
    acted:r.acted.slice(),folded:r.folded.slice(),exchanged:r.exchanged.slice(),log:r.log.slice()}
}

export function markDraw(r:Position,amount:number){
  const seat=r.turn
  requireMove(r.stage==='draw'&&Number.isInteger(amount)&&amount>=0&&amount<=5)
  r.exchanged[seat]=true
  r.log.push({seat,stage:'draw',key:'draw',amount,to:0,allIn:false})
}

export function settle(r:Position,showdown:boolean,hands:(number[]|null)[]){
  const scores=hands.map((h,i)=>{
    if(!showdown||r.folded[i])return 0
    requireMove(h)
    return best(r.board.concat(h)).score
  })
  const payment=award(r.paid,r.folded,scores,r.dealer)
  const delta=payment.won.map((amount,i)=>amount-r.paid[i])
  r.result={...payment,delta,showdown}
  r.stack=r.start.map((n,i)=>n+delta[i])
  r.stage='done'
  r.turn=-1
}

type Reveal=(count:number)=>number[]
const nextStreet:Partial<Record<Stage,Stage>>={preflop:'flop',flop:'turn',turn:'river',draw:'final'}
function startStreet(r:Position,reveal:Reveal){
  const next=r.stage==='preflop'&&r.variant==='draw'?'draw':nextStreet[r.stage]
  if(!next)return false
  r.stage=next
  r.price=0
  r.lastRaise=big
  r.street.fill(0)
  r.acted.fill(null)
  if(r.variant==='holdem')r.board.push(...reveal(next==='flop'?3:1))
  return true
}

// Skip closed betting rounds, but never skip a live player's draw. A
// blind or all-in can end the betting before the first voluntary action.
// Return whether to show down, or undefined when an action is pending.
export function advance(r:Position,after:number,reveal:Reveal):boolean|undefined{
  const live=r.folded.flatMap((out,i)=>out?[]:[i])
  if(live.length===1)return false
  const active=live.filter(i=>r.stack[i]>0)
  do{
    const drawing=r.stage==='draw'
    if(active.length<2)r.price=Math.max(...live.map(i=>r.street[i]))
    for(let step=1;step<=r.count;step++){
      const i=(after+step)%r.count
      if(r.folded[i])continue
      if(drawing?!r.exchanged[i]:r.stack[i]>0&&(r.street[i]<r.price||active.length>1&&r.acted[i]===null)){
        r.turn=i
        return
      }
    }
    after=r.dealer
  }while(startStreet(r,reveal))
  return true
}
