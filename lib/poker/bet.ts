import {requireMove,type Entry,type Move,type Position} from './model.ts'

export type Actions={call:number;min:number;max:number;canRaise:boolean}
export function legal(p:Position):Actions{
  const i=p.turn
  if(i<0||p.stage==='draw')return {call:0,min:0,max:0,canRaise:false}
  const call=Math.min(p.stack[i],Math.max(0,p.price-p.street[i]))
  const max=p.street[i]+p.stack[i]
  const min=Math.min(max,p.price+p.lastRaise)
  // Short all-ins can cumulatively reopen action. Measure the change
  // separately for each player, from the price they last acted on.
  const previous=p.acted[i]
  const open=previous===null||p.price-previous>=p.lastRaise
  const opponent=p.stack.some((n,j)=>i!==j&&!p.folded[j]&&n>0)
  return {call,min,max,canRaise:open&&opponent&&max>p.price}
}

export function contribute(p:Position,i:number,amount:number,key:Entry['key']){
  p.stack[i]-=amount
  p.paid[i]+=amount
  p.street[i]+=amount
  p.log.push({seat:i,stage:p.stage,key,amount,to:p.street[i],allIn:p.stack[i]===0})
}

// Only the round transition calls this, on a fresh working copy.
export function bet(p:Position,move:Move){
  const i=p.turn
  const {call,min,max,canRaise}=legal(p)
  switch(move.key){
    case 'raise':{
      requireMove(canRaise&&move.to>=min&&move.to<=max)
      contribute(p,i,move.to-p.street[i],p.price?'raise':'bet')
      p.lastRaise=Math.max(p.lastRaise,move.to-p.price)
      p.price=move.to
      break
    }
    case 'fold':
      requireMove(call>0)
      p.folded[i]=true
      contribute(p,i,0,'fold')
      break
    case 'check':case 'call':
      requireMove(move.key===(call?'call':'check'))
      contribute(p,i,call,move.key)
      break
    default:requireMove(false)
  }
  p.acted[i]=p.price
}
