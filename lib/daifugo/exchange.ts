import {rank,sorted} from './cards.ts'
import {note,remove,type Round} from './model.ts'
import {active,around,settle,win} from './ranks.ts'

export function prepare(r:Round){
  const {rules,previous,hands}=r
  if(!previous.length){
    const card=rules.includes('diamond')?2:rules.includes('club')?3:undefined
    if(card!==undefined){
      const seat=hands.findIndex(hand=>hand.includes(card))
      if(seat!==-1){
        r.starter=seat
        if(rules.includes('force3'))r.must=card
      }
    }
  }else if(rules.includes('poor'))r.starter=previous[previous.length-1]
  else if(rules.includes('rich'))r.starter=previous[0]

  for(const i of around(r,r.starter)){
    const ranks=hands[i].map(rank)
    if(rules.includes('mono')&&new Set(ranks.filter(n=>n<16)).size===13)win(r,i,'モノポリー')
    else if(rules.includes('heaven')&&ranks.every(n=>n<16&&ranks.filter(k=>k===n).length===2))win(r,i,'天和')
  }
  settle(r,r.starter)
  if(r.order)return
  r.starter=around(r,r.starter).find(i=>active(r,i))!
  if(r.must!==undefined&&!hands[r.starter].includes(r.must))delete r.must
  r.turn=r.starter
  if(!previous.length)return
  const [high,rich]=previous,low=previous[r.count-1],poor=previous[r.count-2]
  if(active(r,high)&&active(r,low)){
    if(rules.includes('upheaval')&&hands[low].every(c=>rank(c)<=10)){
      const hold=hands[high]
      hands[high]=hands[low]
      hands[low]=hold
      note(r,low,'天変地異・大富豪と全ての札を交換')
    }else if(rules.includes('tribute'))r.trades.push({from:high,to:low,count:2})
  }
  if(rules.includes('inner')&&r.count>=4&&active(r,rich)&&active(r,poor))
    r.trades.push({from:rich,to:poor,count:1})
  exchange(r)
}

export function exchange(r:Round,chosen?:number[]){
  r.trades=r.trades.filter(t=>active(r,t.from)&&active(r,t.to))
  if(chosen)r.trades.find(t=>!t.returned)!.returned=chosen
  const next=r.trades.find(t=>!t.returned)
  if(next){
    r.turn=next.from
    r.ask={kind:'exchange',count:next.count,recipient:next.to}
    return
  }
  for(const {from,to,count,returned} of r.trades){
    const weight=(c:number)=>r.rules.includes('protect')&&c>=52?-1:c
    const strong=r.hands[to].slice().sort((a,b)=>weight(b)-weight(a)).slice(0,count)
    r.hands[from]=sorted([...remove(r.hands[from],returned!),...strong])
    r.hands[to]=sorted([...remove(r.hands[to],strong),...returned!])
    note(r,from,count+'枚ずつ交換')
  }
  r.trades=[]
  delete r.ask
  r.turn=around(r,r.starter).find(i=>active(r,i))!
}
