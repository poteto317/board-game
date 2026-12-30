import {validIndex,type Side} from '../common.ts'
import {rank,red,shuffle} from '../daifugo/cards.ts'

export type Pair<T>=[T,T]
export type Play={slot:number;card:number;pile:Side;top:number;phase:number}
export type Fault='invalid'|'stale'|'number'|'side'|'wait'
export type Board={
  hands:Pair<(number|null)[]>
  piles:Pair<number>
  stock:Pair<number>
  phase:number
  stuck:boolean
  ready:Pair<boolean>
  flipAt:number|null
  winner:Side|'draw'|null
}
export type Match=Board&{
  packs:Pair<number[]>
  reserved:Pair<number|null>
}

export function adjacent(a:number,b:number){
  if(!validIndex(a,52)||!validIndex(b,52))return false
  const diff=Math.abs(rank(a)-rank(b))
  return diff===1||diff===12
}

export function left(b:Board,seat:Side){
  return b.stock[seat]+b.hands[seat].filter(c=>c!==null).length
}

export function visible(m:Match):Board{
  const {hands,piles,stock,phase,stuck,ready,flipAt,winner}=m
  return {hands:[hands[0].slice(),hands[1].slice()],piles:[...piles],stock:[...stock],
    phase,stuck,ready:[...ready],flipAt,winner}
}

export function isPlay(p:unknown):p is Play{
  if(!p||typeof p!=='object')return false
  const {slot,card,pile,top,phase}=p as Play
  return validIndex(slot,4)&&validIndex(pile,2)&&validIndex(card,52)&&validIndex(top,52)&&validIndex(phase,52)
}

export function deal(now:number):Match{
  const cards=shuffle(52)
  const packs:Pair<number[]>=[cards.filter(red),cards.filter(c=>!red(c))]
  const m:Match={
    hands:[packs[0].splice(0,4),packs[1].splice(0,4)],
    piles:[packs[0].pop()!,packs[1].pop()!],stock:[21,21],
    phase:0,stuck:false,ready:[false,false],flipAt:null,winner:null,
    packs,reserved:[null,null]
  }
  settle(m,now)
  return m
}

function settle(m:Match,now:number){
  const a=left(m,0),b=left(m,1)
  if(!a||!b)m.winner=a?1:b?0:'draw'
  const blocked=m.winner===null&&!m.hands.some(hand=>hand.some(c=>c!==null&&m.piles.some(top=>adjacent(c,top))))
  // Refresh once per change of action, including two consecutive re-deals.
  if(m.stuck||blocked)m.phase++
  m.stuck=blocked
  m.ready=[blocked&&m.stock[0]>0,blocked&&m.stock[1]>0]
  m.flipAt=m.ready[0]&&m.ready[1]?now+1000:null
}

export function check(b:Board,seat:Side,p:Play):Fault|null{
  if(!validIndex(seat,2)||!isPlay(p))return 'invalid'
  if(b.winner!==null||b.phase!==p.phase||b.hands[seat][p.slot]!==p.card||b.piles[p.pile]!==p.top)return 'stale'
  if(b.stuck)return b.ready[seat]?'wait':p.pile!==seat?'side':null
  return adjacent(p.card,p.top)?null:'number'
}

function draw(m:Match,seat:Side){
  const card=m.packs[seat].pop()
  m.stock[seat]=m.packs[seat].length
  return card??null
}

export function place(m:Match,seat:Side,p:Play,now:number):Fault|null{
  const fault=check(m,seat,p)
  if(fault)return fault
  if(m.stuck){
    m.reserved[seat]=p.slot
    m.ready[seat]=true
    if(m.ready[0]&&m.ready[1])m.flipAt=now+1000
  }else{
    m.piles[p.pile]=p.card
    m.hands[seat][p.slot]=draw(m,seat)
    settle(m,now)
  }
  return null
}

// Resolve one pair per beat. Even a delayed poll must leave time to see the next pair.
export function advance(m:Match,now:number){
  if(m.winner!==null||m.flipAt===null||now<m.flipAt)return false
  for(const seat of [0,1] as const){
    const slot=m.reserved[seat]
    if(slot===null)m.piles[seat]=draw(m,seat)!
    else{
      m.piles[seat]=m.hands[seat][slot]!
      m.hands[seat][slot]=null
    }
  }
  m.reserved=[null,null]
  settle(m,now)
  return true
}
