import type {Rules} from './rules.ts'

export const suits=['♠','♥','♦','♣']
export const numbers=Array.from({length:13},(_,i)=>3+i)
export const rank=(card:number)=>Math.floor(card/4)+3
export const suit=(card:number)=>card<52?card%4:-1
export const red=(card:number)=>suit(card)===1||suit(card)===2
export const face=(n:number)=>n>=11?['J','Q','K','A','2','ジョーカー'][n-11]:String(n)
export const label=(card:number)=>card>=52?'ジョーカー'+(card-51):suits[suit(card)]+face(rank(card))
export const sorted=(cards:number[])=>cards.slice().sort((a,b)=>a-b)
export const deckSize=(rules:Rules)=>rules.includes('double')?54:rules.includes('joker')?53:52
export type RandomIndex=(size:number)=>number
export const randomIndex:RandomIndex=size=>crypto.getRandomValues(new Uint32Array(1))[0]%size

export function shuffle(count:number){
  const deck=Array.from({length:count},(_,n)=>n)
  const random=crypto.getRandomValues(new Uint32Array(count))
  for(let i=count-1;i>0;i--){
    const j=random[i]%(i+1)
    const tmp=deck[j]
    deck[j]=deck[i]
    deck[i]=tmp
  }
  return deck
}

export function subsets<T>(items:T[],size:number):T[][]{
  if(size===0)return [[]]
  if(items.length<size||size<0)return []
  if(items.length===size)return [items]
  return items.flatMap((v,i)=>subsets(items.slice(i+1),size-1).map(rest=>[v,...rest]))
}
