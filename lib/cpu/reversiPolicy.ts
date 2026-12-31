import type {Position,Side} from '../game.ts'
import type {Decision} from './decision.ts'
import {budget} from './search.ts'
import {reversi} from './reversi.ts'
import {squares,weights} from './reversiSquares.ts'

// One empty border lets a ray stop at the edge without wrapping to another row.
const directions=[-11,-10,-9,-1,1,9,10,11]
const padded=Array.from({length:64},(_,i)=>11+i+2*(i>>3))
const corners=[0,7,56,63]
const nearest=padded.map((_,i)=>((i&7)<4?0:7)+(i<32?0:56))
const color=(turn:Side)=>turn===0?1:-1

export class PolicyBoard {
  private board=new Int8Array(100)
  private spaces:number[]
  private flips=new Uint8Array(8*64)

  constructor(cells:string[]){
    for(let i=0;i<64;i++)this.board[padded[i]]=cells[i]==='b'?1:cells[i]==='w'?-1:0
    this.spaces=squares.filter(i=>!cells[i])
  }

  cells(){
    return padded.map(i=>this.board[i]===1?'b':this.board[i]===-1?'w':'')
  }

  winner():Side|null{
    let balance=0
    for(const i of padded)balance+=this.board[i]
    return balance===0?null:balance>0?0:1
  }

  // Keep captured locations for make/unmake during one-ply evaluation.
  private captures(to:number,side:number,offset=0){
    const board=this.board,origin=padded[to]
    let n=0
    for(const d of directions){
      let j=origin+d
      if(board[j]!==-side)continue
      do{j+=d}while(board[j]===-side)
      if(board[j]===side)while((j-=d)!==origin)this.flips[offset+n++]=j
    }
    return n
  }

  private legal(to:number,side:number){
    const board=this.board,origin=padded[to]
    for(const d of directions){
      let j=origin+d
      if(board[j]!==-side)continue
      do{j+=d}while(board[j]===-side)
      if(board[j]===side)return true
    }
    return false
  }

  options(turn:Side){
    return this.spaces.filter(to=>this.legal(to,color(turn)))
  }

  canPlay(turn:Side){
    const side=color(turn)
    for(const to of this.spaces)if(this.legal(to,side))return true
    return false
  }

  put(turn:Side,to:number){
    const side=color(turn),n=this.captures(to,side)
    if(!n||this.board[padded[to]])throw Error('Illegal Reversi move')
    this.board[padded[to]]=side
    for(let i=0;i<n;i++)this.board[this.flips[i]]=side
    this.spaces.splice(this.spaces.indexOf(to),1)
  }

  // Exact negamax with a separate undo segment per ply. A pass doesn't cost
  // a placement and two consecutive passes finish a game with empty squares.
  private finish(side:number,depth:number,alpha:number,beta:number,pass=false):number{
    const offset=depth*64
    let best=-65
    for(const to of this.spaces){
      const i=padded[to]
      if(this.board[i])continue
      const n=this.captures(to,side,offset)
      if(!n)continue
      this.board[i]=side
      for(let j=0;j<n;j++)this.board[this.flips[offset+j]]=side
      const score=-this.finish(-side,depth+1,-beta,-alpha)
      this.board[i]=0
      for(let j=0;j<n;j++)this.board[this.flips[offset+j]]=-side
      if(score>best)best=score
      if(best>=beta)return best
      if(best>alpha)alpha=best
    }
    if(best>-65)return best
    if(!pass&&depth<this.spaces.length)return -this.finish(-side,depth,-beta,-alpha,true)
    let diff=0
    for(const i of padded)diff+=this.board[i]
    return diff*side
  }

  private value(to:number,side:number,n:number,exact:boolean){
    const board=this.board,origin=padded[to]
    const corner=nearest[to],late=this.spaces.length<=10
    const square=to!==corner&&weights[to]<-10&&board[padded[corner]]?9:weights[to]
    board[origin]=side
    for(let i=0;i<n;i++)board[this.flips[i]]=side
    let score
    if(exact)score=-this.finish(-side,1,-65,65)
    else{
      let replies=0,exposed=0,ours=0
      for(const j of this.spaces){
        if(j===to)continue
        if(this.legal(j,side))ours++
        if(!this.legal(j,-side))continue
        replies++
        if(corners.includes(j))exposed++
      }
      score=square*2+n*(late?8:-3)+ours*8-replies*14-exposed*210+(replies===0?140:0)
    }
    board[origin]=0
    for(let i=0;i<n;i++)board[this.flips[i]]=-side
    return score
  }

  // The strategic decision is drawn again at each move. When it is skipped,
  // the order and the two draws match the original beginner exactly.
  choose(turn:Side,chance:number,random:()=>number):Decision{
    // From 0 to 10000, replace beginner moves with positional ones.
    // Each further band replaces a growing share of moves with one more ply.
    const draw=random(),tie=random(),ticket=random()*10000
    const deep=ticket<chance-10000
    if(deep&&this.spaces.length>7){
      const pos:Position={kind:'reversi',cells:this.cells(),turn,ply:60-this.spaces.length}
      if(ticket<chance-20000)return reversi(pos,budget('hard',{time:Infinity,random}),3)
      return reversi(pos,budget('normal',{time:Infinity,random}))
    }
    const side=color(turn),exact=this.spaces.length<=(deep?7:6)
    const strategic=ticket<chance
    const moves:number[]=[]
    let best=-1,second=-1,high=-Infinity,next=-Infinity
    for(const to of this.spaces){
      const n=this.captures(to,side)
      if(!n)continue
      moves.push(to)
      const value=strategic?this.value(to,side,n,exact):n
      if(value>high){
        second=best;next=high
        best=to;high=value
      }else if(value>next){second=to;next=value}
    }
    if(!moves.length)throw Error('No legal Reversi move')
    if(moves.length===1)return {move:{to:best},method:'only'}
    if(strategic)return {move:{to:high===next&&tie>=.5?second:best},method:exact?'endgame':'onePly'}
    if(draw<.52)return {move:{to:moves[Math.floor(tie*moves.length)]},method:'random'}
    return {move:{to:tie<.5?best:second},method:'flips'}
  }
}

export function policyMove(pos:Position,chance:number,random:()=>number){
  return new PolicyBoard(pos.cells).choose(pos.turn,chance,random)
}
