import {rank,type RandomIndex} from '../daifugo/cards.ts'

export const pack=Array.from({length:52},(_,i)=>i)
export const value=(card:number)=>rank(card)===15?2:rank(card)
export function validCards(cards:unknown):cards is number[]{
  return Array.isArray(cards)&&cards.length<=52&&cards.every(c=>Number.isInteger(c)&&c>=0&&c<52)&&
    new Set(cards).size===cards.length&&!cards.includes(undefined)
}

// Reject the incomplete last interval before reducing the random number.
export const secureIndex:RandomIndex=size=>{
  const end=2**32-2**32%size
  const word=new Uint32Array(1)
  do{crypto.getRandomValues(word)}while(word[0]>=end)
  return word[0]%size
}
export function shuffled(cards:number[],random:RandomIndex=secureIndex){
  const deck=cards.slice()
  for(let i=deck.length-1;i>0;i--){
    const j=random(i+1)
    const c=deck[i]
    deck[i]=deck[j]
    deck[j]=c
  }
  return deck
}

type Stock={deck:number[];discard:number[]}
export function refill(pool:Stock,random:RandomIndex){
  pool.deck=shuffled(pool.deck.concat(pool.discard),random)
  pool.discard=[]
}

// Mutate only the working draw pile, never the hand. A player cannot
// receive their own discards in the same exchange.
export function drawCards(pool:Stock,hand:number[],changes:number[],random:RandomIndex=secureIndex){
  if(pool.deck.length<changes.length)refill(pool,random)
  const next=hand.map(c=>changes.includes(c)?pool.deck.shift()!:c)
  pool.discard.push(...changes)
  return next
}
