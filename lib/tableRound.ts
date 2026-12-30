import {other,type Side} from './common.ts'
import {newResultId,type Finish} from './results.ts'

export type Outcome={winner:Side|null;reason:string}
type Ending={game:{outcome:Outcome|null};votes:Side[];round:number;finished?:Finish}

export function finishRound<R extends Ending>(r:R,at:number,outcome:Outcome):R{
  return {...r,game:{...r.game,outcome},finished:{id:newResultId(),at}}
}

/** Resigning and agreeing on a rematch; anything else is the game's own move. */
export function endRound<R extends Ending>(r:R,op:string,seat:Side,now:number,next:(round:number)=>R):R|'invalid'|'move'{
  if(r.game.outcome){
    if(op!=='rematch')return 'invalid'
    if(r.votes.includes(seat))return r
    return r.votes.length?next(r.round+1):{...r,votes:[seat]}
  }
  if(op==='resign')return finishRound(r,now,{winner:other(seat),reason:'投了'})
  return op==='move'?'move':'invalid'
}
