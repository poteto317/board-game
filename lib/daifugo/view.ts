import {face} from './cards.ts'
import {pickupFlags,type Pickups} from './handoff.ts'
import {requireMove,sequence,type Position,type Question,type Round} from './model.ts'

export type View=Position&{
  seat:number; hand:number[]; counts:number[]; ask?:Question; waiting?:Question['kind']; ace?:number; pickups?:Pickups
}

export function seatState(v:Position,i:number){
  if(v.winners.includes(i))return (v.winners.indexOf(i)+1)+'位'
  if(v.resigned.includes(i))return '投了'
  if(v.fallen===i)return '都落ち'
  if(v.losers.includes(i))return (v.count-v.losers.indexOf(i))+'位'
  return v.passed.includes(i)?'パス':i===v.turn?'手番':''
}

export function strength(v:Position){
  const flags=[v.rev?'革命':v.custom?'特別な強さ':'',v.back?'11バック':'',v.frozen?'革命不可':''].filter(Boolean)
  const label=sequence(v).filter(n=>n!==16||v.rules.includes('joker')).map(n=>n===16?'★':face(n)).join(' ')
  return {flags,label}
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
