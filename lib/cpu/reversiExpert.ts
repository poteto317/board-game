import type {Position} from '../game.ts'
import type {Decision} from './decision.ts'
import {Board,count} from './reversiBits.ts'
import {heuristic} from './reversiEval.ts'
import {SearchTable} from './reversiTable.ts'
import {stages,interval,nextStage} from './reversiStages.ts'
import {weights} from './reversiSquares.ts'

type Limits={depth:number;end:number;nodes:number;noise:number}
export {stages} from './reversiStages.ts'

const stop=Symbol('search limit')
const infinity=100000
const first=(word:number)=>31-Math.clz32(word&-word)

function terminal({p,q,o,r}:Board){
  const diff=count(p)+count(q)-count(o)-count(r)
  return Math.sign(diff)*30000+diff
}

// One reusable set of legal children per ply. In a late position giving
// the opponent fewer choices is a useful ordering for alpha-beta cutoffs.
class Frame {
  board=new Board()
  pass=new Board()
  children:Board[]=[]
  order=new Uint8Array(64)
  priority=new Int16Array(64)
  best=-1

  prepare(b:Board,principal:number){
    let low=b.low,high=b.high,n=0
    while(low||high){
      const to=low?first(low):32+first(high)
      if(low)low&=low-1
      else high&=high-1
      const child=this.children[to]??(this.children[to]=new Board())
      b.play(to,child)
      const replies=count(child.low)+count(child.high)
      const priority=to===principal?20000:weights[to]+(replies?-12*replies:500)
      this.priority[to]=priority
      let j=n++
      while(j&&priority>this.priority[this.order[j-1]]){
        this.order[j]=this.order[j-1]
        j--
      }
      this.order[j]=to
    }
    return n
  }
}

class Search {
  private frames=Array.from({length:40},()=>new Frame())
  private table=new SearchTable()
  private noise=new Int16Array(64)
  private nodes=0

  private solve(b:Board,depth:number,empty:number,ply:number,alpha:number,beta:number,passed=false):number{
    if(--this.nodes<0)throw stop
    const f=this.frames[ply]
    if(!(b.low|b.high)){
      if(!empty||passed)return terminal(b)
      f.pass.set(b.o,b.r,b.p,b.q)
      const value=-this.solve(f.pass,depth,empty,ply+1,-beta,-alpha,true)
      f.best=-1
      return value
    }
    if(depth===0)return heuristic(b,empty)
    const table=this.table
    const slot=depth>=3?table.slot(b):-1
    if(slot>=0&&table.probe(slot,b,depth,alpha,beta)){
      f.best=table.move
      return table.value
    }

    const start=alpha
    let best=-infinity,move=-1
    const sort=depth>=3
    let low=b.low,high=b.high
    const total=sort?f.prepare(b,table.move):0
    for(let j=0;sort?j<total:low||high;j++){
      let to,child
      if(sort){
        to=f.order[j]
        child=f.children[to]
      }else{
        to=low?first(low):32+first(high)
        if(low)low&=low-1
        else high&=high-1
        child=f.board
        b.play(to,child)
      }
      // Search the current principal variation first. Other moves only
      // need a full window if they might be better and don't cut off.
      let value
      if(j&&depth>=3&&alpha+1<beta){
        value=-this.solve(child,depth-1,empty-1,ply+1,-alpha-1,-alpha)
        if(value>alpha&&value<beta)value=-this.solve(child,depth-1,empty-1,ply+1,-beta,-alpha)
      }else value=-this.solve(child,depth-1,empty-1,ply+1,-beta,-alpha)
      if(value>best){best=value;move=to}
      if(value>alpha)alpha=value
      if(alpha>=beta)break
    }
    if(slot>=0)table.store(slot,b,depth,move,best,start,beta)
    f.best=move
    return best
  }

  decide(pos:Position,limits:Limits,random:()=>number):Decision{
    const f=this.frames[0],b=f.board.load(pos)
    const n=f.prepare(b,-1)
    if(!n)throw Error('No legal Reversi move')
    if(n===1)return {move:{to:f.order[0]},method:'only'}
    const empty=64-count(b.p|b.o)-count(b.q|b.r)
    const exact=empty<=limits.end
    const target=exact?empty:Math.min(empty,limits.depth)
    const noise=exact?0:limits.noise
    for(let i=0;i<n;i++)this.noise[f.order[i]]=Math.floor(random()*(noise+1))
    this.nodes=limits.nodes
    this.table.reset()
    let move=f.order[0],reply=-1,completed=0
    for(let depth=1;depth<=target;depth++){
      // Keep a complete midgame decision in reserve when trying a full solve.
      if(exact&&depth>limits.depth&&depth<target)continue
      try{
        let best=-infinity,to=-1,next=-1
        for(let j=0;j<n;j++){
          const square=f.order[j],offset=this.noise[square]
          const child=f.children[square]
          const value=-this.solve(child,depth-1,empty-1,1,-infinity,-best+offset)+offset
          if(value>best){
            best=value;to=square
            next=depth>1&&(child.low|child.high)?this.frames[1].best:-1
          }
        }
        move=to;reply=next;completed=depth
        const first=f.order.indexOf(move)
        f.order[first]=f.order[0];f.order[0]=move
      }catch(e){if(e!==stop)throw e;break}
    }
    const method=completed===empty?'endgame':completed>1?'search':completed?'onePly':'quick'
    return {move:{to:move},method,...(reply<0?{}:{reply:{to:reply}})}
  }
}

let engine:Search|undefined
export function searchMove(pos:Position,limits:Limits,random:()=>number){
  engine??=new Search()
  return engine.decide(pos,limits,random)
}

export function expertMove(pos:Position,stage:number,random:()=>number){
  if(!Number.isInteger(stage)||!stages[stage])throw RangeError('Invalid Reversi stage')
  return searchMove(pos,stages[stage],random)
}

export function masterStage(n:number,draw:number,ticket?:number){
  const stage=Math.floor(n/interval),fraction=n%interval
  const alternate=fraction>0&&(ticket===undefined?draw*interval<fraction:ticket===1)
  return alternate?nextStage[stage]:stage
}

// Conditioning the ticket for a calibration game must never shift the
// independent noise for this move. Pure stages ignore the override.
export function masterMove(pos:Position,n:number,random:()=>number,ticket?:number){
  return expertMove(pos,masterStage(n,random(),ticket),random)
}
