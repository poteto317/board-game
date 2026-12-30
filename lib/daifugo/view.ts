import {pickupFlags,type Pickups} from './handoff.ts'
import {requireMove,type Position,type Question,type Round} from './model.ts'

export type View=Position&{
  seat:number; hand:number[]; counts:number[]; ask?:Question; waiting?:Question['kind']; ace?:number; pickups?:Pickups
}

export function latestClear(p:Position){
  return p.pile?undefined:p.log.at(-1)?.cleared
}

// Always build an allowlisted response. A future private field on Round
// must not leak simply because a client needs a new public property.
export function view(r:Round,seat:number):View{
  requireMove(Number.isInteger(seat)&&seat>=0&&seat<r.count)
  const {count,rules,turn,direction,rev,back,frozen,custom,lock,pile,owner,passed,
    previous,winners,losers,fallen,resigned,order,log,ply,ace}=r
  return {count,rules,turn,direction,rev,back,frozen,custom,lock,pile,owner,passed,
    previous,winners,losers,fallen,resigned,order,log,ply,ace,seat,hand:r.hands[seat],
    counts:r.hands.map(h=>h.length),waiting:r.ask?.kind,
    ...(turn===seat?{ask:r.ask,must:r.must,pickups:pickupFlags(r)}:{})}
}
