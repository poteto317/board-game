import {suit} from '../daifugo/cards.ts'
import {validCards,value} from './cards.ts'

export type Hand={score:number;category:number;cards:number[]}
const names=['ハイカード','ワンペア','ツーペア','スリーカード','ストレート','フラッシュ',
  'フルハウス','フォーカード','ストレートフラッシュ']
export const handName=(h:Hand)=>h.category===8&&value(h.cards[0])===14?'ロイヤルフラッシュ':names[h.category]

// The five cards are in comparison order, e.g. pair, pair, kicker.
// Suits never enter the score. Base 15 leaves room for ace high.
function hand(category:number,cards:number[]):Hand{
  let score=category
  for(const c of cards)score=score*15+value(c)
  return {score,category,cards}
}
function straight(cards:number[]){
  const run:number[]=[]
  for(const c of cards){
    const prev=run.at(-1)
    if(prev!==undefined){
      const gap=value(prev)-value(c)
      if(!gap)continue
      if(gap>1)run.length=0
    }
    run.push(c)
    if(run.length===5)return run
  }
  if(run.length===4&&value(run[3])===2&&value(cards[0])===14)return [...run,cards[0]]
}

// Evaluate the whole pool once. Prefer the earlier card on equal ranks so
// that playing the board can highlight the shared cards consistently.
export function best(cards:number[]):Hand{
  if(cards.length<5||cards.length>7||!validCards(cards))throw new RangeError('5〜7枚の異なる札が必要です')
  const sorted=cards.slice().sort((a,b)=>value(b)-value(a))
  const suits:number[][]=[[],[],[],[]],groups:number[][]=[]
  for(const c of sorted){
    suits[suit(c)].push(c)
    const group=groups.at(-1)
    if(group&&value(group[0])===value(c))group.push(c)
    else groups.push([c])
  }
  const flush=suits.find(s=>s.length>=5)
  if(flush){
    const run=straight(flush)
    // With at most seven cards a flush cannot coexist with quads or a full house.
    return run?hand(8,run):hand(5,flush.slice(0,5))
  }
  groups.sort((a,b)=>b.length-a.length)
  const [a,b]=groups
  if(a.length===4)return hand(7,[...a,sorted.find(c=>value(c)!==value(a[0]))!])
  if(a.length===3&&b.length>=2)return hand(6,[...a,b[0],b[1]])
  const run=straight(sorted)
  if(run)return hand(4,run)
  if(a.length===3)return hand(3,[...a,b[0],groups[2][0]])
  if(b.length===2){
    const kicker=sorted.find(c=>value(c)!==value(a[0])&&value(c)!==value(b[0]))!
    return hand(2,[...a,...b,kicker])
  }
  if(a.length===2)return hand(1,[...a,b[0],groups[2][0],groups[3][0]])
  return hand(0,sorted.slice(0,5))
}
