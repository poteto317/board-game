import type {Rules} from './rules.ts'
import {sorted,suit} from './cards.ts'
import {effectCount,power,type Lock,type Play,type Position} from './model.ts'

const marks=(x:Play)=>sorted(x.cards.map(suit).filter(s=>s>=0))
// In a run, unlike a set, even a substituted card has a fixed suit.
function knownMarks(x:Play){
  const actual=marks(x)
  if(actual.length===x.cards.length)return actual
  if(x.shape==='stairs'&&actual.length)return Array<number>(x.cards.length).fill(actual[0])
}
const redCount=(values:number[])=>values.filter(s=>s===1||s===2).length
function missing(have:number[],want:number[]){
  const left=have.slice()
  let absent=0
  for(const s of want){
    const i=left.indexOf(s)
    if(i<0)absent++
    else left.splice(i,1)
  }
  return absent
}
// A joker has to satisfy every suit and color restriction with one
// assignment. At most two cards are wild, and a run fixes their suit.
function matchMarks(lock:Lock,actual:number[],wild:number,stairs:boolean):boolean{
  if(!lock.suits&&!lock.required&&lock.red===undefined)return true
  if(wild){
    const choices=stairs?[actual[0]]:[0,1,2,3]
    return choices.some(s=>matchMarks(lock,[...actual,s],wild-1,stairs))
  }
  if(lock.suits&&missing(actual,lock.suits))return false
  if(lock.required&&missing(actual,lock.required))return false
  return lock.red===undefined||redCount(actual)===lock.red
}
export function fits(p:Position,x:Play){
  const {lock,pile,rules}=p
  if(!pile)return true
  if(lock.face&&x.ranks.some(n=>n>=11&&n<=13))return false
  const actual=marks(x)
  const wild=x.cards.length-actual.length
  if(wild&&rules.includes('breakLock'))return true
  if(lock.gap&&power(p,x)-power(p,pile)!==lock.gap)return false
  return matchMarks(lock,actual,wild,x.shape==='stairs')
}

export function nextLock(p:Position,x:Play){
  const {pile,rules}=p
  const lock={...p.lock}
  const effects:Rules=[]
  const current=knownMarks(x)
  const prev=pile&&knownMarks(pile)
  if(x.special==='unlock')return {lock:{},effects}
  const broken=x.cards.some(c=>c>=52)&&rules.includes('breakLock')
  if(broken){
    if(lock.suits||lock.required||lock.red!==undefined||lock.gap)effects.push('breakLock')
    delete lock.suits;delete lock.required;delete lock.red;delete lock.gap
  }
  const gap=pile?power(p,x)-power(p,pile):0
  if(!broken&&!lock.gap&&(rules.includes('step')&&gap===1||rules.includes('line')&&gap===2)){
    lock.gap=gap
    effects.push(gap===1?'step':'line')
  }
  if(pile&&current&&prev&&!broken){
    const same=prev.join()===current.join()
    const strict=rules.includes('strict')&&same&&gap===1
    if(strict||same&&rules.includes('suit')){
      if(!lock.suits||strict&&!p.lock.gap)effects.push(strict?'strict':'suit')
      lock.suits=current
      if(strict)lock.gap=gap
    }
    if(rules.includes('partial')&&current.length>1){
      const added=current.filter(s=>prev.includes(s)&&!lock.required?.includes(s))
      if(added.length){
        lock.required=Array.from(new Set([...(lock.required??[]),...added]))
        effects.push('partial')
      }
    }
    const n=redCount(current)
    if(rules.includes('color')&&redCount(prev)===n&&lock.red!==n){
      lock.red=n
      effects.push('color')
    }
    if(rules.includes('milk')&&current.length===1&&pile.ranks[0]===3&&x.ranks[0]===9){
      lock.red=1
      effects.push('milk')
    }
  }
  if(!lock.sealed){
    const wall=rules.includes('wall')&&effectCount(p,x,9)>0
    if(wall){lock.sealed=true;effects.push('wall')}
    const five=current&&!broken&&rules.includes('fiveLock')&&effectCount(p,x,5)>0
    if(five)effects.push('fiveLock')
    if(current&&!broken&&(wall||five))lock.suits=current
    if(!lock.face&&rules.includes('banFace')&&effectCount(p,x,6)){
      lock.face=true
      effects.push('banFace')
    }
  }
  return {lock,effects}
}
