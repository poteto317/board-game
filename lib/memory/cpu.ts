import {randomIndex,rank} from '../daifugo/cards.ts'
import type {Level} from '../cpu/level.ts'
import type {Board} from './game.ts'

export type Recall=[position:number,value:number][]
const capacity={easy:2,normal:8,hard:52}

export function observe(previous:Recall,board:Board,level:Level):Recall{
  const seen=previous.filter(([pos])=>board.cards[pos]===null)
  for(const pos of board.open){
    const card=board.cards[pos]
    if(typeof card==='number')seen.push([pos,rank(card)])
  }
  return seen.slice(-capacity[level])
}

export function choose(board:Board,memory:Recall,random=randomIndex){
  if(board.over||board.open.length===2)return null
  const known=memory.filter(([pos])=>board.cards[pos]===null)
  const first=board.cards[board.open[0]]
  const pair=known.find(([i,value])=>typeof first==='number'
    ?value===rank(first)
    :known.some(([j,other])=>j!==i&&value===other))
  if(pair)return pair[0]
  const hidden=board.cards.flatMap((card,i)=>card===null?[i]:[])
  const fresh=hidden.filter(i=>!known.some(([pos])=>i===pos))
  const choices=fresh.length?fresh:hidden
  return choices[random(choices.length)]
}
