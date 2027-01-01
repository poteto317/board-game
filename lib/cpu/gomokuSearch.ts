import type {Position} from '../game.ts'
import {firstFive,type Decision} from './decision.ts'
import {fiveTactic} from './gomoku.ts'
import {GomokuBoard} from './gomokuBoard.ts'
import {gomokuProfile} from './gomokuProfile.ts'
import {threat} from './gomokuShapes.ts'
import {gomokuStages,type Limits} from './gomokuStages.ts'

// Without a time limit the clock is never read, so a result depends only on
// the position, the limits and the random numbers.
export type SearchOptions={random:()=>number;time?:number;now?:()=>number}
export type Searched=Decision&{depth:number;nodes:number;value:number}

export const mate=100000
const infinity=mate+1000,mateZone=mate-1000
const decided=(value:number)=>Math.abs(value)>mateZone
const stop=Symbol('search limit')
const cells=225,maxPly=60
// Sorted moves read at every step, and at the first step of a deep search.
const width=12,rootWidth=24
const slots=1<<17
const exact=1,atLeast=2,atMost=3

class Search {
  private readonly board=new GomokuBoard()
  private readonly lists=Array.from({length:maxPly+1},()=>new Int32Array(cells))
  private readonly orders=Array.from({length:maxPly+1},()=>new Int32Array(cells))
  private readonly slotLo=new Int32Array(slots)
  private readonly slotHi=new Int32Array(slots)
  private readonly slotMove=new Int16Array(slots)
  private readonly slotValue=new Int32Array(slots)
  private readonly slotInfo=new Uint8Array(slots*2)
  private readonly best=new Int16Array(maxPly+2)
  // Positions where a chain of fours was already found not to win.
  private readonly failed=new Set<number>()
  private nodes=0
  private allowed=0
  private guarded=false
  private fours=0
  private width=0
  // Threats are followed beyond the depth limit up to this many plies.
  private reach=0
  private deadline=Infinity
  private now=()=>0

  private visit(){
    this.nodes++
    if(this.guarded&&this.nodes>this.allowed)throw stop
    if(this.deadline!==Infinity&&(this.nodes&255)===0&&this.now()>=this.deadline)throw stop
  }

  // Moves worth reading, sorted. Against a threatened open four only the
  // squares of that line, or a four of one's own, can help.
  private moves(ply:number,first:number){
    const {board:{kind,order,count,turn}}=this,list=this.lists[ply],value=this.orders[ply]
    const mine=turn*cells,theirs=(1-turn)*cells
    const urgent=count[8*(1-turn)+threat.wins]>0
    let n=0
    for(let i=0;i<cells;i++){
      const a=order[mine+i],b=order[theirs+i]
      if(!a&&!b)continue
      if(urgent&&kind[mine+i]<threat.four&&kind[theirs+i]<threat.four)continue
      const score=i===first?1<<28:a*5+b*4
      let j=n++
      while(j>0&&value[j-1]<score){value[j]=value[j-1];list[j]=list[j-1];j--}
      value[j]=score;list[j]=i
    }
    return urgent?n:Math.min(n,this.width)
  }

  // Win by making a four on every move. Each four leaves one reply.
  private chase(depth:number):number{
    const {board}=this,{turn,kind,count}=board
    if(count[8*turn+threat.five])return board.find(turn,threat.five)
    const danger=count[8*(1-turn)+threat.five]
    if(danger>1)return -1
    if(!danger&&count[8*turn+threat.wins])return board.find(turn,threat.wins)
    if(depth<=0||!count[8*turn+threat.four]&&!count[8*turn+threat.fourThree]&&!count[8*turn+threat.wins])return -1
    const key=(board.hi&0x1fffff)*2**32+(board.lo>>>0)
    if(this.failed.has(key))return -1
    this.visit()
    const from=turn*cells,only=danger?board.find(1-turn,threat.five):-1
    for(let least:number=threat.wins;least>=threat.four;least--)for(let i=0;i<cells;i++){
      if(kind[from+i]!==least||only>=0&&i!==only)continue
      board.play(i)
      // A stone that blocks may still leave the other player a five.
      let won=false
      if(!count[8*(1-turn)+threat.five]){
        const reply=board.find(turn,threat.five)
        board.play(reply)
        won=this.chase(depth-1)>=0
        board.undo(reply)
      }
      board.undo(i)
      if(won)return i
    }
    this.failed.add(key)
    return -1
  }

  private solve(depth:number,ply:number,alpha:number,beta:number):number{
    this.visit()
    const {board}=this,{turn,count}=board,other=1-turn
    this.best[ply]=-1
    if(board.ply>=cells)return 0
    if(count[8*turn+threat.five]){
      this.best[ply]=board.find(turn,threat.five)
      return mate-ply-1
    }
    const danger=count[8*other+threat.five]
    if(danger){
      // The only move. Reading on costs little, so it does not use depth.
      const i=board.find(other,threat.five)
      this.best[ply]=i
      if(danger>1)return ply+2-mate
      if(ply>=maxPly)return this.judge()
      board.play(i)
      const value=-this.solve(depth,ply+1,-beta,-alpha)
      board.undo(i)
      this.best[ply]=i
      return value
    }
    if(count[8*turn+threat.wins]){
      this.best[ply]=board.find(turn,threat.wins)
      return mate-ply-3
    }
    const {lo,hi}=board,slot=(lo^hi>>>9)&slots-1
    let first=-1
    if(this.slotInfo[2*slot+1]&&this.slotLo[slot]===lo&&this.slotHi[slot]===hi){
      first=this.slotMove[slot]
      const kind=this.slotInfo[2*slot+1]
      let value=this.slotValue[slot]
      if(value>mateZone)value-=ply
      else if(value<-mateZone)value+=ply
      if(this.slotInfo[2*slot]>=Math.max(0,depth)&&(kind===exact||(kind===atLeast?value>=beta:value<=alpha))){
        this.best[ply]=first
        return value
      }
    }
    const store=(value:number,move:number,kind:number)=>{
      this.slotLo[slot]=lo;this.slotHi[slot]=hi;this.slotMove[slot]=move
      this.slotValue[slot]=value>mateZone?value+ply:value<-mateZone?value-ply:value
      this.slotInfo[2*slot]=Math.max(0,depth);this.slotInfo[2*slot+1]=kind
      this.best[ply]=move
      return value
    }
    if(this.fours&&first<0){
      const i=this.chase(this.fours)
      if(i>=0)return store(mate-ply-5,i,exact)
    }
    // An open four is coming, so judge the position only after the defence.
    if(depth<=0&&ply<=this.reach&&count[8*other+threat.wins])depth=1
    if(depth<=0||ply>=maxPly)return store(this.judge(),-1,exact)
    const start=alpha,n=this.moves(ply,first),list=this.lists[ply]
    let high=-infinity,chosen=-1
    for(let j=0;j<n;j++){
      const i=list[j]
      board.play(i)
      let value
      if(!j)value=-this.solve(depth-1,ply+1,-beta,-alpha)
      else{
        const less=depth>=3&&j>5?1:0
        value=-this.solve(depth-1-less,ply+1,-alpha-1,-alpha)
        if(value>alpha&&less)value=-this.solve(depth-1,ply+1,-alpha-1,-alpha)
        if(value>alpha&&value<beta)value=-this.solve(depth-1,ply+1,-beta,-alpha)
      }
      board.undo(i)
      if(value>high){high=value;chosen=i}
      if(value>alpha)alpha=value
      if(alpha>=beta)break
    }
    if(!n)return store(this.judge(),-1,exact)
    return store(high,chosen,high<=start?atMost:high>=beta?atLeast:exact)
  }
  // The player to move can use the better shapes first.
  private judge(){
    const {value,turn,count}=this.board
    let v=value[turn]*1.35-value[1-turn]
    if(count[8*turn+threat.fourThree])v+=400
    else if(count[8*turn+threat.doubleThree]&&!count[8*(1-turn)+threat.wins])v+=250
    return Math.round(v)
  }

  decide(pos:Position,limits:Limits,{random,time,now=()=>performance.now()}:SearchOptions):Searched{
    const {board}=this
    this.deadline=time===undefined?Infinity:now()+time
    this.now=now
    this.nodes=0
    const result=(to:number,method:Decision['method'],depth=0,value=0,reply=-1):Searched=>
      ({move:{to},method,...(reply>=0?{reply:{to:reply}}:{}),depth,nodes:this.nodes,value})
    if(!pos.ply)return limits.random?result(firstFive[Math.floor(random()*firstFive.length)],'opening'):result(firstFive[0],'center')
    board.load(pos.cells,pos.turn)
    const {count,turn}=board
    if(count[8*turn+threat.five])return result(board.find(turn,threat.five),'win',0,mate-1)
    const moves:number[]=[]
    for(let i=0;i<cells;i++)if(!board.stones[i]&&(board.order[i]||board.order[cells+i]))moves.push(i)
    if(!moves.length)for(let i=0;i<cells;i++)if(!board.stones[i])moves.push(i)
    if(board.ply===cells-1)return result(moves[0],'only')
    if(random()<limits.random){
      const close=moves.filter(i=>this.touches(i))
      const list=close.length?close:moves
      return result(list[Math.floor(random()*list.length)],'nearby')
    }
    if(count[8*(1-turn)+threat.five])return result(board.find(1-turn,threat.five),'block')
    const named=(to:number)=>fiveTactic(pos,to,'fork')
    if(count[8*turn+threat.wins]){
      const to=board.find(turn,threat.wins)
      return result(to,named(to)?'fork':'search',1,mate-3)
    }
    this.slotInfo.fill(0);this.failed.clear()
    this.fours=limits.fours;this.width=limits.depth>1?width:cells
    this.allowed=limits.nodes;this.guarded=false
    const appeal=(i:number)=>board.order[turn*cells+i]*5+board.order[(1-turn)*cells+i]*4
    moves.sort((a,b)=>appeal(b)-appeal(a)||a-b)
    if(limits.depth>1)moves.length=Math.min(moves.length,rootWidth)
    const noise=new Map(moves.map(m=>[m,Math.floor(random()*(limits.noise+1))]))
    let chosen=moves[0],reply=-1,completed=0,high=0
    for(let depth=1;depth<=limits.depth;depth++){
      this.reach=depth+6
      let best=-infinity,move=-1,next=-1
      try{
        for(const m of moves){
          // Winning and losing lines only differ by a few points, so the
          // error never counts there. A lost position is defended longest.
          const bias=noise.get(m)!,floor=decided(best)?best:best-bias
          board.play(m)
          let value
          if(best>-infinity){
            value=-this.solve(depth-1,1,-floor-1,-floor)
            if(value>floor)value=-this.solve(depth-1,1,-infinity,-floor)
          }else value=-this.solve(depth-1,1,-infinity,infinity)
          board.undo(m)
          const score=decided(value)?value:value+bias
          if(score>best){best=score;move=m;next=this.best[1]}
        }
        chosen=move;reply=next;completed=depth;high=best
        moves.splice(moves.indexOf(move),1)
        moves.unshift(move)
      }catch(e){
        if(e!==stop)throw e
        // The search stopped in the middle of a line.
        board.load(pos.cells,pos.turn)
        // Out of time before any depth finished: use the best move so far.
        if(!completed&&move>=0)chosen=move
        break
      }
      // The node limit starts after the first depth. The clock always counts.
      this.guarded=true
      if(this.nodes>=this.allowed||this.deadline!==Infinity&&now()>=this.deadline)break
      if(decided(high))break
    }
    if(!completed)return result(chosen,'quick')
    return result(chosen,'search',completed,high,completed>1?reply:-1)
  }
  private touches(i:number){
    const {stones}=this.board,x=i%15,y=Math.floor(i/15)
    for(let r=Math.max(0,y-2);r<=Math.min(14,y+2);r++)
      for(let c=Math.max(0,x-2);c<=Math.min(14,x+2);c++)if(stones[15*r+c])return true
    return false
  }
}

let engine:Search|undefined
export function searchGomoku(pos:Position,limits:Limits,options:SearchOptions){
  engine??=new Search()
  return engine.decide(pos,limits,options)
}

// The stage is drawn even when it is fixed. Every ID then uses the same
// random numbers for the rest of the move.
export function gomokuMove(pos:Position,n:number,options:SearchOptions){
  return searchGomoku(pos,gomokuStages[gomokuProfile.stageOf(n,options.random())],options)
}
