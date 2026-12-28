import {pack} from './cards.ts'
import type {Problem} from './drill.ts'
import type {Move,Variant} from './model.ts'
import {review} from './review.ts'
import {deal,step} from './round.ts'
import {view} from './view.ts'

// Use the table's own dealing and betting rules. No result, replay id,
// or account is needed to practise these two decisions.
export function* example(variant:Variant):Generator<void,Problem>{
  const draw=variant==='draw'
  // Two pair (nines and aces) or three aces on the river.
  const top=draw?[24,0,25,1,7,2,44,3,45,4]:[11,44,30,45,46,32,28,51,17]
  const deck=top.concat(pack.filter(c=>!top.includes(c)))
  let r=deal(2,variant,{dealer:draw?1:0,deck})
  r=step(r,r.turn,{key:'call'})
  r=step(r,r.turn,{key:'check'})
  if(!draw){
    for(let i=0;i<4;i++)r=step(r,r.turn,{key:'check'})
    r=step(r,r.turn,{key:'raise',to:r.stack[r.turn]})
  }
  const v=view(r,0)
  const actual:Move=draw?{key:'draw',cards:v.hand}:{key:'fold'}
  const advice=yield* review(v,actual)
  return {v,initial:v.hand,finding:{...advice,step:v.log.length-1}}
}
