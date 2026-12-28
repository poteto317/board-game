import {note,type Position,type Round} from './model.ts'

export function titleOf(count:number,place:number){
  if(place===0)return '大富豪'
  if(place===count-1)return '大貧民'
  if(count>=4&&place===1)return '富豪'
  if(count>=4&&place===count-2)return '貧民'
  return '平民'
}

export const active=(r:Position,i:number)=>i>=0&&i<r.count&&r.fallen!==i&&!r.winners.includes(i)&&!r.losers.includes(i)
export function around(p:Position,start:number){
  return Array.from({length:p.count},(_,i)=>(start+i*p.direction+p.count)%p.count)
}
export function others(r:Position,start:number){
  return around(r,start).slice(1).filter(i=>active(r,i))
}
export function lose(r:Round,i:number,reason:string){
  if(!active(r,i))return
  r.losers.push(i)
  note(r,i,reason+'・'+(r.count-r.losers.length+1)+'位')
}
function end(r:Round,order:number[]){
  r.order=order
  delete r.ask
  delete r.flow
  r.queue=[]
  r.trades=[]
}
export function win(r:Round,seat:number,reason='上がり'){
  if(r.order||!active(r,seat))return
  r.winners.push(seat)
  note(r,seat,reason+'・'+r.winners.length+'位')
  if(r.winners.length!==1||!r.previous.length)return
  if(r.rules.includes('overthrow')&&r.previous.at(-1)===seat){
    note(r,seat,'下剋上・前回の順位が逆転')
    end(r,[...r.previous.slice().reverse().filter(i=>!r.losers.includes(i)),...r.losers.slice().reverse()])
  }else if(r.rules.includes('fall')&&active(r,r.previous[0])){
    r.fallen=r.previous[0]
    note(r,r.fallen,'都落ち')
  }
}

// Resolve all seats affected by the same move before assigning the final
// remaining seat. A player penalized first stays below later penalties.
export function settle(r:Round,start:number){
  if(r.order)return
  for(const i of around(r,start))if(!r.hands[i].length)win(r,i)
  if(r.order)return
  const rest=around(r,start).filter(i=>active(r,i))
  if(rest.length<=1)end(r,[...r.winners,...rest,...r.fallen===undefined?[]:[r.fallen],...r.losers.slice().reverse()])
}
