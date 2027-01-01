import {initial,play} from '../lib/game.ts'
import {goLegal} from '../lib/go.ts'

export const seeded=value=>()=>(value=value*48271%2147483647)/2147483647

// Random games with many captures. Passing is rare until the board is full.
export function* games(size,count,seed=7){
  const random=seeded(seed*size)
  for(let g=0;g<count;g++){
    let pos=initial('go',size)
    while(!pos.go.review&&pos.ply<size*size*3){
      const legal=goLegal(pos)
      yield {pos,legal}
      pos=play(pos,legal.length?{to:legal[Math.floor(random()*legal.length)]}:{control:'pass',to:-1})
    }
  }
}
// Rows of a diagram: X is Black, O is White and a dot is empty.
export function diagram(rows,turn=0,extra={}){
  const cells=rows.join('').replace(/\s/g,'').split('').map(c=>c==='X'?'b':c==='O'?'w':'')
  return {kind:'go',turn,cells,ply:cells.filter(Boolean).length,go:{n:Math.sqrt(cells.length),captures:[0,0],passes:0},...extra}
}
