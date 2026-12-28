import {rank} from './cards.ts'
import {combinations} from './combinations.ts'
import {fits} from './locks.ts'
import {power,reversed,type Play,type Position,type Special} from './model.ts'

function special(p:Position,x:Play):Special|undefined{
  if(x.special)return x.special
  if(x.shape!=='group')return
  const {pile,rules}=p
  const count=x.cards.length,n=x.ranks[0]
  if(rules.includes('storm')&&count===3&&x.cards.every(c=>rank(c)===3))return 'storm'
  if(!pile)return
  if(count===1&&pile.cards.length===1){
    if(pile.ranks[0]===16){
      if(p.rev&&rules.includes('spade2'))return x.cards[0]===48?'spade2':undefined
      if(x.cards[0]===0&&rules.includes('spade'))return 'spade'
    }
    if(rules.includes('assassin')&&n===(reversed(p)?15:3)&&pile.ranks[0]===(reversed(p)?3:15))return 'assassin'
  }
  if(rules.includes('unlock')&&count===pile.cards.length&&n===6&&
    (p.lock.gap||p.lock.suits||p.lock.required||p.lock.red!==undefined))return 'unlock'
  if(rules.includes('fusion')&&pile.shape==='group'&&count+pile.cards.length===4&&
    n===pile.ranks[0]&&n!==16&&!p.frozen)return 'fusion'
}

export function legal(p:Position,hand:number[]):Play[]{
  const {pile}=p
  if(p.order)return []
  return combinations(p,hand).flatMap(x=>{
    if(p.must!==undefined&&!x.cards.includes(p.must))return []
    const action=special(p,x)
    if(action)return [{...x,special:action}]
    if(!pile)return [x]
    if(x.shape!==pile.shape||x.cards.length!==pile.cards.length)return []
    if(x.shape==='skipRun'&&x.ranks[1]-x.ranks[0]!==pile.ranks[1]-pile.ranks[0])return []
    return power(p,x)>power(p,pile)&&fits(p,x)?[x]:[]
  })
}
