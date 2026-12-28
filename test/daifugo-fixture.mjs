import assert from 'node:assert/strict'
import {deal,step} from '../lib/daifugo/round.ts'
import {legal} from '../lib/daifugo/legal.ts'
import {sorted} from '../lib/daifugo/cards.ts'

export const num=(rank,suit=0)=>4*(rank-3)+suit
export const set=(n,len)=>Array.from({length:len},(_,i)=>num(n,i))
export const full=(n=52)=>Array.from({length:n},(_,i)=>i)
export function board(rules=[],hands=[[0,1],[4,5],[8,9],[12,13]],previous=[]){
  const r=deal(hands.length,[],[],full(),0)
  return {...r,rules,hands,previous,hidden:[],log:[]}
}
export const act=(r,key,fields={})=>step(r,r.turn,{key,...fields})
export const pick=(r,cards)=>legal(r,r.hands[r.turn]).find(x=>sorted(x.cards).join()===sorted(cards).join())
export function play(r,cards,extra={}){
  const x=pick(r,cards)
  assert.ok(x,'出せない '+cards+' / '+JSON.stringify(r.pile))
  return act(r,x.key,extra)
}
export const pass=r=>act(r,'pass')
export const ask=r=>r.ask?.kind
export const packed=r=>sorted([...r.hands.flat(),...r.hidden,...r.discard,...r.pile?.cards??[]])
