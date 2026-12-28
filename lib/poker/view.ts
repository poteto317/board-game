import type {Position,Round} from './model.ts'

export type View=Position&{seat:number;hand:number[];shown:(number[]|null)[]}

// The wire format is an allow-list. A hand-off curtain uses seat -1.
// In particular, draw logs contain a count, never the discarded cards.
export function view(r:Round,seat:number):View{
  const {variant,count,dealer,turn,stage,start,stack,paid,street,price,lastRaise,acted,folded,
    exchanged,board,log,result}=r
  const hand=seat>=0&&seat<count&&!folded[seat]?r.hands[seat]:[]
  const shown=r.hands.map((h,i)=>result?.showdown&&!folded[i]?h:null)
  return {variant,count,dealer,turn,stage,start,stack,paid,street,price,lastRaise,acted,folded,
    exchanged,board,log,result,seat,hand,shown}
}
