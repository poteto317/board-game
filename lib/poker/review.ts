import {label} from '../daifugo/cards.ts'
import {legal} from './bet.ts'
import {describe,explain} from './coach.ts'
import {best,handName} from './hand.ts'
import {requireMove,total,validMove,type Move} from './model.ts'
import {projection,sample,trialDecks} from './odds.ts'
import type {Replay} from './replay.ts'
import type {View} from './view.ts'

export type Estimate={move:Move;cost:number;net:number}
export type Advice={actual:Estimate;best:Estimate;gap:number;threshold:number;mistake:boolean;reason:string}
export const trials=512

export function sameMove(a:Move,b:Move){
  if(a.key==='draw')return b.key==='draw'&&a.cards.length===b.cards.length&&a.cards.every(c=>b.cards.includes(c))
  if(a.key==='raise')return b.key==='raise'&&a.to===b.to
  return a.key===b.key
}

export function choices(v:View,actual:Move):Move[]{
  requireMove(v.turn>=0&&v.turn===v.seat&&!v.result&&validMove(actual))
  if(v.stage==='draw'){
    requireMove(actual.key==='draw'&&actual.cards.every(c=>v.hand.includes(c)))
    return Array.from({length:32},(_,mask)=>({key:'draw',cards:v.hand.filter((_,i)=>mask&(1<<i))}))
  }
  const {call,min,max,canRaise}=legal(v)
  const options:Move[]=[{key:call?'call':'check'}]
  if(call)options.push({key:'fold'})
  if(canRaise){
    const to=Math.min(max,Math.max(min,v.price+Math.ceil((total(v.paid)+call)/2)))
    options.push({key:'raise',to})
    if(actual.key==='raise'&&actual.to!==to&&actual.to>=min&&actual.to<=max)options.push(actual)
  }
  requireMove(options.some(m=>sameMove(m,actual)))
  return options
}

export function verdict(pot:number,gap:number,error:number){
  const threshold=Math.max(2,pot*.05,3*error)
  return {threshold,mistake:gap>threshold}
}

const points=(n:number)=>Math.abs(n).toLocaleString('ja-JP',{maximumFractionDigits:1})+'点'
function reason(v:View,actual:Estimate,top:Estimate,refund:number){
  const m=top.move
  const cards=v.board.concat(v.hand)
  const now=cards.length>=5?'今の役は'+handName(best(cards))+'。':'手札は'+v.hand.map(label).join('・')+'。'
  if(!sameMove(m,actual.move)&&top.net===actual.net){
    return now+'この試算では、どちらを選んでも追加の支払いを引いた平均の取り分は同じです。'
  }
  if(m.key==='draw'){
    const plan=explain(v,m,true)
    return plan+(actual.move.key==='draw'&&actual.move.cards.length&&!m.cards.length?
      'ここで札を替えると、今の組み合わせを崩します。':'')
  }
  if(m.key==='fold'){
    return now+'続けるにはさらに'+legal(v).call+'点必要です。見込める取り分より負担が大きいので、ここで降りると追加の出費を防げます。'
  }
  if(m.key==='check'){
    if(actual.cost>0)return now+'チェックなら追加0点で続けられます。相手が応じると、賭け増した分を取り戻しにくい局面です。'
    return now+'追加0点で続けられます。ここで賭け増さなくてもポットを獲得する可能性が残ります。'
  }
  const added=points(top.cost)+'を追加すると、受け取りは平均'+points(top.net+top.cost)+'の見込みです。'
  if(m.key==='raise'){
    const extra=refund?'相手の上限を超えた'+points(refund)+'は勝敗にかかわらず戻り、平均の受け取りに含まれます。':''
    return now+added+'相手が払える範囲で応じると、'+describe(v,m)+'で取り分を増やせそうです。'+extra
  }
  if(actual.move.key==='call')return now+added+'自分から額を上げずにポットを争えます。'
  return now+added+(actual.move.key==='raise'?'コールで費用を抑えて勝負できます。':'降りると、今のポットを受け取る機会を失います。')
}

// Compare paired payoffs. Lucky or unlucky outcomes in the real game
// cannot affect the estimate or its uncertainty. Yield between batches.
export function* review(v:View,actual:Move,initial:number[]=v.hand):Generator<void,Advice>{
  const list=choices(v,actual)
  const index=list.findIndex(m=>sameMove(m,actual))
  const pay=list.map(m=>projection(v,m))
  const sums=list.map(()=>0),squares=list.map(()=>0)
  const next=trialDecks()
  const drawing=v.stage==='draw'
  for(let n=0;n<trials;n++){
    const deck=next()
    const scores=(change?:number[])=>{
      const {hands,board}=sample(v,initial,deck(),change)
      return hands.map((h,i)=>v.folded[i]?0:best(board.concat(h)).score)
    }
    const fixed=drawing?null:scores()
    const values=list.map((m,i)=>pay[i].net(fixed??scores(m.key==='draw'?m.cards:undefined)))
    for(const [i,value] of values.entries()){
      sums[i]+=value
      squares[i]+=(value-values[index])**2
    }
    if((n+1)%(drawing?2:32)===0)yield
  }
  const winner=sums.indexOf(Math.max(...sums))
  const estimate=(i:number):Estimate=>({move:list[i],cost:pay[i].cost,net:sums[i]/trials})
  const played=estimate(index),top=estimate(winner)
  const gap=top.net-played.net
  const error=Math.sqrt(Math.max(0,squares[winner]/trials-gap**2)/(trials-1))
  return {actual:played,best:top,gap,...verdict(total(v.paid),gap,error),reason:reason(v,played,top,pay[winner].refund)}
}

export type Finding=Advice&{step:number}
export function* analyze(game:Replay){
  const items:Finding[]=[]
  const first=game.frames[0]
  for(const [i,move] of game.moves.entries()){
    if(!move)continue
    const v=game.frames[i]
    const answer=yield* review(v,move,first.hand)
    items.push({...answer,step:i+1})
  }
  return items.sort((a,b)=>Number(b.mistake)-Number(a.mistake)||(a.mistake?b.gap-a.gap:0)||a.step-b.step)
}
