import {other,type Side} from '../common.ts'
import type {Level} from '../cpu/level.ts'
import {adjacent,check,type Board,type Play} from './match.ts'

const pace={easy:2050,normal:1080,hard:535}
export const delay=(level:Level)=>Math.round(pace[level]*(0.88+Math.random()*0.24))

// Estimate follow-ups with just the cards that are already face up.
// We cannot know either replacement card or the other player's choice.
function score(b:Board,seat:Side,p:Play){
  const remains=(s:Side)=>b.hands[s].filter((c,i)=>c!==null&&(s!==seat||i!==p.slot)&&
    (adjacent(c,p.card)||(!b.stuck&&adjacent(c,b.piles[other(p.pile)])))).length
  return remains(seat)*5-remains(other(seat))
}

export function think(b:Board,seat:Side,level:Level):Play|null{
  if(b.winner!==null||b.ready[seat])return null
  const plan=level==='hard'||(level==='normal'&&Math.random()<0.55)
  let choice:Play|null=null,best=-Infinity
  b.hands[seat].forEach((card,slot)=>{
    if(card===null)return
    for(const pile of [0,1] as const){
      const p={slot,card,pile,top:b.piles[pile],phase:b.phase}
      if(check(b,seat,p))continue
      const value=Math.random()+(plan?score(b,seat,p):0)
      if(value>best){best=value;choice=p}
    }
  })
  return choice
}
