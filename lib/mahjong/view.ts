import {choices,furiten,waits,completes} from './actions.ts'
import {indicators,remaining,seats,type Round,type Seat} from './model.ts'
import {score} from './score.ts'

// This is the only position a client or a CPU seat receives during a game.
// In particular, never spread the server round, a foreign hand, or the pending
// response collection into a reply.
export function view(r:Round,seat:Seat){
  const own=r.hands[seat]
  const waiting=waits(own)
  const blocked=furiten(own,waiting)
  const options=choices(r,seat)
  const offered=seat!==r.turn&&r.pending?.tile
  const noYaku=!!(offered&&!blocked&&completes(own,offered)&&!score(r,seat,offered))||
    !!(!r.result&&r.turn===seat&&own.draw&&completes({...own,draw:undefined},own.draw)&&!score(r,seat))
  return {
    seat,turn:r.turn,dealer:r.dealer,number:r.number,honba:r.honba,sticks:r.sticks,
    points:r.points,left:remaining(r),indicators:indicators(r),last:r.last,
    hands:seats.map(s=>{
      const h=r.hands[s]
      return {count:h.tiles.length+(h.draw?1:0),river:h.river,melds:h.melds,riichi:h.riichi}
    }),
    own,options,waiting,blocked,noYaku,responding:!!r.pending,result:r.result,
    shown:r.result?seats.map(s=>{
      if(r.result?.win?.seat!==s&&!r.result?.tenpai?.includes(s))return null
      const h=r.hands[s]
      return [...h.tiles,...(r.result.win?[r.result.win.tile]:[])]
    }):undefined
  }
}
export type View=ReturnType<typeof view>
