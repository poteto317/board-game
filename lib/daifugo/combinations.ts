import {numbers,rank,sorted,subsets,suit} from './cards.ts'
import type {Play,Position,Shape} from './model.ts'

function play(shape:Shape,cards:number[],ranks=cards.map(rank)):Play{
  return {shape,cards,ranks,key:shape+':'+cards.join('.')+':'+ranks.join('.')}
}

// A rank bucket has at most four cards. Jokers are added separately so a
// pair of jokers on its own has no invented rank or suit.
function groups(byRank:number[][],wild:number[],length?:number){
  const out:Play[]=[]
  for(let n=3;n<=16;n++){
    const set=byRank[n]
    for(let k=1;k<=set.length;k++){
      for(let j=0;j<=(n===16?0:wild.length);j++){
        if(length&&k+j!==length)continue
        for(const a of subsets(set,k))for(const b of subsets(wild,j))
          out.push(play('group',[...a,...b],Array(k+j).fill(n)))
      }
    }
  }
  return out
}

function runs(p:Position,hand:number[],jokers:number[],byRank:number[][]){
  const out:Play[]=[]
  const size=p.pile?.cards.length
  const held=new Set(hand)
  const wild=p.rules.includes('wildRun')?jokers:[]
  function extend(start:number,s:number,gap:number,cards:number[],ranks:number[],left:number[]){
    const k=cards.length
    if(k>=(gap===1?3:4)&&(!size||k===size))
      out.push(play(gap===1?'stairs':'skipRun',cards,ranks))
    if(k===13||k===size)return
    let next=start+k*gap
    if(next>15){
      if(gap!==1||!p.rules.includes('wrap'))return
      next-=13
    }
    const id=4*(next-3)+s,seq=[...ranks,next]
    if(held.has(id))extend(start,s,gap,[...cards,id],seq,left)
    // With two identical jokers, their permutation never changes the move.
    if(gap===1)for(const j of left){
      if(left.length===1&&j===52&&cards.includes(53))continue
      extend(start,s,gap,[...cards,j],seq,left.filter(c=>c!==j))
    }
  }
  function emperor(start:number,cards:number[]){
    if(cards.length===4){out.push(play('emperor',cards));return}
    for(const id of byRank[start+cards.length])
      if(!cards.some(c=>suit(c)===suit(id)))emperor(start,[...cards,id])
  }
  for(const n of numbers){
    if(p.rules.includes('emperor')&&n<=12&&(!p.pile||p.pile.shape==='emperor'))emperor(n,[])
    for(let s=0;s<4;s++){
      if(p.rules.includes('stairs')&&(!p.pile||p.pile.shape==='stairs'))extend(n,s,1,[],[],wild)
      if(p.rules.includes('skipRun')&&(!p.pile||p.pile.shape==='skipRun'))
        for(let gap=2;n+3*gap<=15;gap++)extend(n,s,gap,[],[],[])
    }
  }
  return out
}

export function combinations(p:Position,hand:number[]){
  const byRank:number[][]=Array.from({length:17},()=>[])
  for(const c of sorted(hand))byRank[rank(c)].push(c)
  const {pile,rules}=p
  const length=pile&&!rules.includes('storm')&&!rules.includes('fusion')?pile.cards.length:undefined
  const out=groups(byRank,rules.includes('wild')?byRank[16]:[],length)
  if(rules.includes('stairs')||rules.includes('skipRun')||rules.includes('emperor'))
    out.push(...runs(p,hand,byRank[16],byRank))
  if(!pile&&rules.includes('cross'))for(const threes of subsets(byRank[3],2))
    for(const six of byRank[6])for(const nine of byRank[9])
      out.push({...play('cross',[...threes,six,nine]),special:'cross'})
  return out
}
