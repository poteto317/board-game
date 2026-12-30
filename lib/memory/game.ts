import {validIndex} from '../common.ts'
import {rank,shuffle} from '../daifugo/cards.ts'

export type Size=12|24|52
export type Game={
  deck:number[]
  taken:boolean[]
  open:number[]
  turn:number
  scores:number[]
  attempts:number
}

export function deal(size:Size){
  if(size===52)return shuffle(52)
  const cards=shuffle(13).slice(0,size/2).flatMap(n=>shuffle(4).slice(0,2).map(suit=>n*4+suit))
  return shuffle(size).map(i=>cards[i])
}

export function start(deck:number[],players:number,turn=0):Game{
  return {deck,taken:deck.map(()=>false),open:[],scores:Array(players).fill(0),turn,attempts:0}
}

export function flip(g:Game,pos:unknown):Game{
  if(g.open.length===2||!validIndex(pos,g.deck.length)||g.taken[pos]||g.open.includes(pos))return g
  return {...g,open:[...g.open,pos],attempts:g.attempts+g.open.length}
}

function matches(g:Game){
  const [a,b]=g.open
  return g.open.length===2&&rank(g.deck[a])===rank(g.deck[b])
}

export function settle(g:Game):Game{
  if(g.open.length!==2)return g
  if(!matches(g))return {...g,turn:(g.turn+1)%g.scores.length,open:[]}
  const taken=g.taken.map((previous,i)=>previous||g.open.includes(i))
  const scores=g.scores.map((n,i)=>i===g.turn?n+1:n)
  return {...g,taken,scores,open:[]}
}

export function winners(scores:number[]){
  const best=Math.max(...scores)
  return scores.flatMap((n,i)=>n===best?[i]:[])
}

// Construct the public board explicitly. Neither clients nor the CPU need the face-down deck.
export function view(g:Game){
  const cards=g.deck.map((card,i)=>g.taken[i]?'taken' as const:g.open.includes(i)?card:null)
  const match=matches(g)
  const remaining=cards.length/2-g.scores.reduce((sum,n)=>sum+n,0)
  const misses=g.attempts-(cards.length/2-remaining)-(match?1:0)
  return {cards,open:g.open,turn:g.turn,scores:g.scores,attempts:g.attempts,match,misses,remaining,over:remaining===0}
}

export type Board=ReturnType<typeof view>
