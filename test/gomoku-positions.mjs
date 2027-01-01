import {initial,play} from '../lib/game.ts'

export const seeded=value=>()=>(value=value*48271%2147483647)/2147483647
export const at=(x,y)=>15*y+x
// Random games, half of them close together so that lines grow and collide.
export function* positions(games,seed=11){
  const random=seeded(seed)
  for(let g=0;g<games;g++){
    let pos=initial('gomoku')
    const span=g%2?15:8
    while(!pos.outcome&&pos.ply<200){
      const to=at(Math.floor(random()*span),Math.floor(random()*span))
      if(pos.cells[to]){if(pos.cells.every((c,i)=>c||i%15>=span||i/15>=span))break;continue}
      yield pos
      pos=play(pos,{to})
    }
  }
}
