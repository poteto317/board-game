import type {Position} from '../game.ts'
import type {Decision} from './decision.ts'
import {ChessBoard,actionOf,fromOf,toOf,promotionOf} from './chessBoard.ts'
import {evaluate,worthOpening} from './chessEval.ts'
import {chessStages,interval,type Limits} from './chessStages.ts'

// Without a time limit the clock is never read, so a result depends only on
// the position, the limits and the random numbers.
export type SearchOptions={random:()=>number;time?:number;now?:()=>number;plain?:boolean}
export type Searched=Decision&{depth:number;nodes:number;value:number}

export const mate=100000
const infinity=mate+1000,mateZone=mate-1000
const stop=Symbol('search limit')
const maxPly=100
const slots=1<<17
const exact=1,atLeast=2,atMost=3

class Search {
  private readonly board=new ChessBoard()
  private readonly lists=Array.from({length:maxPly+1},()=>new Int32Array(256))
  private readonly orders=Array.from({length:maxPly+1},()=>new Int32Array(256))
  private readonly killers=new Int32Array(2*(maxPly+2))
  private readonly history=new Int32Array(2*64*64)
  private readonly pathLo=new Int32Array(maxPly+2)
  private readonly pathHi=new Int32Array(maxPly+2)
  private readonly slotLo=new Int32Array(slots)
  private readonly slotHi=new Int32Array(slots)
  private readonly slotMove=new Int32Array(slots)
  private readonly slotValue=new Int32Array(slots)
  private readonly slotInfo=new Uint8Array(slots*2)
  // Positions that already occurred twice in the game: once more is a draw.
  private readonly repeated=new Set<string>()
  private readonly best=new Int32Array(maxPly+2)
  private nodes=0
  private allowed=0
  private guarded=false
  private plain=false
  private deadline=Infinity
  private now=()=>0

  private visit(){
    this.nodes++
    if(this.guarded&&this.nodes>this.allowed)throw stop
    if(this.deadline!==Infinity&&(this.nodes&511)===0&&this.now()>=this.deadline)throw stop
  }

  private drawn(ply:number){
    const {board,pathLo,pathHi}=this
    if(board.insufficient()||board.half>=100&&!board.inCheck())return true
    for(let i=ply-2,n=board.half;i>=0&&n>=2;i-=2,n-=2)
      if(pathLo[i]===board.lo&&pathHi[i]===board.hi)return true
    return this.repeated.size>0&&this.repeated.has(board.lo+'/'+board.hi)
  }

  // Sort by the remembered move, then captures of valuable pieces by cheap
  // ones, killer moves and finally moves that caused cutoffs elsewhere.
  private rank(ply:number,n:number,first:number){
    const {board:{cells,turn},killers,history}=this
    const list=this.lists[ply],order=this.orders[ply]
    for(let i=0;i<n;i++){
      const move=list[i],from=fromOf(move),victim=cells[toOf(move)]&7,promotion=promotionOf(move)
      order[i]=move===first?1<<30:
        victim||promotion?(1<<28)+worthOpening[victim]*16+worthOpening[promotion]*16-(cells[from]&7):
        move===killers[2*ply]?(1<<27)+1:move===killers[2*ply+1]?1<<27:
        history[(turn*64+from)*64+toOf(move)]
    }
  }
  private pick(ply:number,from:number,n:number){
    const list=this.lists[ply],order=this.orders[ply]
    let top=from
    for(let i=from+1;i<n;i++)if(order[i]>order[top])top=i
    const move=list[top],score=order[top]
    list[top]=list[from];order[top]=order[from]
    list[from]=move;order[from]=score
    return move
  }

  // Only follow exchanges, promotions and replies to check, so an even
  // trade does not look like a free capture at the end of a line.
  private quiet(ply:number,alpha:number,beta:number):number{
    this.visit()
    const {board}=this
    if(this.drawn(ply))return 0
    const check=board.inCheck()
    let high=-infinity,base=0
    if(ply>=maxPly)return evaluate(board)
    if(!check){
      high=base=evaluate(board)
      if(high>=beta)return high
      if(high>alpha)alpha=high
    }
    const n=board.moves(this.lists[ply],!check)
    this.rank(ply,n,0)
    for(let i=0;i<n;i++){
      const move=this.pick(ply,i,n)
      if(!check&&!this.plain&&!promotionOf(move)&&
        base+worthOpening[board.cells[toOf(move)]&7]+200<alpha)continue
      if(!board.make(move))continue
      this.pathLo[ply+1]=board.lo;this.pathHi[ply+1]=board.hi
      const value=-this.quiet(ply+1,-beta,-alpha)
      board.unmake()
      if(value>high){
        high=value
        if(value>alpha)alpha=value
        if(alpha>=beta)break
      }
    }
    return high===-infinity?ply-mate:high
  }

  private solve(depth:number,ply:number,alpha:number,beta:number,canPass:boolean):number{
    const {board}=this
    if(depth<=0||ply>=maxPly)return this.quiet(ply,alpha,beta)
    this.visit()
    this.best[ply]=0
    if(this.drawn(ply))return 0
    const check=board.inCheck()
    if(check&&!this.plain)depth++
    const slot=(board.lo^board.hi>>>7)&slots-1
    const {lo,hi}=board
    let first=0
    if(this.slotLo[slot]===lo&&this.slotHi[slot]===hi&&this.slotInfo[2*slot+1]){
      first=this.slotMove[slot]
      let value=this.slotValue[slot]
      const kind=this.slotInfo[2*slot+1]
      if(value>mateZone)value-=ply
      else if(value<-mateZone)value+=ply
      if(!this.plain&&this.slotInfo[2*slot]>=depth&&board.half<80&&
        (kind===exact||(kind===atLeast?value>=beta:value<=alpha))){
        this.best[ply]=first
        return value
      }
    }
    // If even passing keeps the advantage, a real move will too. Endings
    // with only pawns can depend on having to move, so never pass there.
    if(canPass&&!this.plain&&!check&&depth>=3&&beta<mateZone&&this.hasPieces()&&evaluate(board)>=beta){
      board.makeNull()
      this.pathLo[ply+1]=board.lo;this.pathHi[ply+1]=board.hi
      const value=-this.solve(depth-1-(depth>6?3:2),ply+1,-beta,1-beta,false)
      board.unmake()
      if(value>=beta)return value>mateZone?beta:value
      this.best[ply]=0
    }

    const start=alpha,n=board.moves(this.lists[ply])
    this.rank(ply,n,first)
    let high=-infinity,chosen=0,played=0
    for(let i=0;i<n;i++){
      const move=this.pick(ply,i,n)
      const calm=!board.cells[toOf(move)]&&!promotionOf(move)
      if(!board.make(move))continue
      played++
      this.pathLo[ply+1]=board.lo;this.pathHi[ply+1]=board.hi
      let value
      if(played===1)value=-this.solve(depth-1,ply+1,-beta,-alpha,true)
      else{
        // Search late, quiet moves less deeply and repeat if they look good.
        const less=!this.plain&&calm&&!check&&depth>=3&&played>4&&!board.inCheck()?(played>14&&depth>4?2:1):0
        value=-this.solve(depth-1-less,ply+1,-alpha-1,-alpha,true)
        if(value>alpha&&less)value=-this.solve(depth-1,ply+1,-alpha-1,-alpha,true)
        if(value>alpha&&value<beta)value=-this.solve(depth-1,ply+1,-beta,-alpha,true)
      }
      board.unmake()
      if(value>high){high=value;chosen=move}
      if(value>alpha)alpha=value
      if(alpha>=beta){
        if(calm){
          if(this.killers[2*ply]!==move){
            this.killers[2*ply+1]=this.killers[2*ply]
            this.killers[2*ply]=move
          }
          const at=(board.turn*64+fromOf(move))*64+toOf(move)
          this.history[at]=Math.min(1<<26,this.history[at]+depth*depth)
        }
        break
      }
    }
    if(!played)return check?ply-mate:0
    if(board.half>=100)return 0
    this.slotLo[slot]=lo;this.slotHi[slot]=hi
    this.slotMove[slot]=chosen
    this.slotValue[slot]=high>mateZone?high+ply:high<-mateZone?high-ply:high
    this.slotInfo[2*slot]=depth
    this.slotInfo[2*slot+1]=high<=start?atMost:high>=beta?atLeast:exact
    this.best[ply]=chosen
    return high
  }
  private hasPieces(){
    const {cells,turn}=this.board
    for(let i=0;i<64;i++){
      const type=cells[i]&7
      if(type>1&&type<6&&cells[i]>>3===turn)return true
    }
    return false
  }

  private reset(pos:Position){
    this.slotInfo.fill(0)
    this.killers.fill(0)
    this.history.fill(0)
    this.repeated.clear()
    for(const [fen,count] of Object.entries(pos.repeats??{}))if(count>=2){
      const {lo,hi}=this.board.load(fen)
      this.repeated.add(lo+'/'+hi)
    }
    this.board.load(pos.fen!)
    this.pathLo[0]=this.board.lo;this.pathHi[0]=this.board.hi
  }

  decide(pos:Position,limits:Limits,{random,time,now=()=>performance.now(),plain=false}:SearchOptions):Searched{
    const {board}=this
    this.deadline=time===undefined?Infinity:now()+time
    this.now=now
    this.plain=plain
    this.reset(pos)
    this.nodes=0
    const list=new Int32Array(256),replies=new Int32Array(256)
    const moves:number[]=[]
    let win=0
    for(let i=0,n=board.moves(list);i<n;i++){
      if(!board.make(list[i]))continue
      moves.push(list[i])
      if(!win&&board.inCheck()){
        let escape=false
        for(let j=0,m=board.moves(replies);j<m&&!escape;j++)if(board.make(replies[j])){board.unmake();escape=true}
        if(!escape)win=list[i]
      }
      board.unmake()
    }
    const result=(move:number,method:Decision['method'],depth=0,value=0,reply=0):Searched=>
      ({move:actionOf(move),method,...(reply?{reply:actionOf(reply)}:{}),depth,nodes:this.nodes,value})
    if(!moves.length)throw Error('No legal move')
    if(moves.length===1)return result(moves[0],'only')
    if(win)return result(win,'win',0,mate-1)
    if(random()<limits.random)return result(moves[Math.floor(random()*moves.length)],'random')

    const noise=new Map(moves.map(m=>[m,Math.floor(random()*(limits.noise+1))]))
    this.allowed=limits.nodes
    this.guarded=false
    // Try captures and promotions first. Other moves keep the order of the
    // generator, so changing that order would change published strategies.
    this.lists[0].set(moves)
    this.rank(0,moves.length,0)
    moves.forEach((_,i)=>{moves[i]=this.pick(0,i,moves.length)})
    let chosen=moves[0],reply=0,completed=0,high=0
    for(let depth=1;depth<=limits.depth;depth++){
      let best=-infinity,move=0,next=0
      try{
        for(const m of moves){
          const bias=noise.get(m)!
          board.make(m)
          this.pathLo[1]=board.lo;this.pathHi[1]=board.hi
          let value
          const floor=best-bias
          this.best[1]=0
          if(best>-infinity){
            value=-this.solve(depth-1,1,-floor-1,-floor,true)
            if(value>floor)value=-this.solve(depth-1,1,-infinity,-floor,true)
          }else value=-this.solve(depth-1,1,-infinity,infinity,true)
          board.unmake()
          if(value+bias>best){best=value+bias;move=m;next=depth>1?this.best[1]:0}
        }
        chosen=move;reply=next;completed=depth;high=best
        moves.splice(moves.indexOf(move),1)
        moves.unshift(move)
      }catch(e){
        if(e!==stop)throw e
        // The search stopped in the middle of a line.
        board.load(pos.fen!)
        // Out of time before any depth finished: use the best move so far.
        if(!completed&&move)chosen=move
        break
      }
      // The node limit starts after the first depth. Only the clock can cut
      // that one short, on positions with very long exchanges.
      this.guarded=true
      if(this.nodes>=this.allowed||this.deadline!==Infinity&&now()>=this.deadline)break
      if(Math.abs(high)>mateZone)break
    }
    if(!completed)return result(chosen,'quick')
    return result(chosen,'search',completed,high,completed>1?this.playable(chosen,reply):0)
  }

  // A cutoff can leave no reply, or one remembered from another line.
  private playable(move:number,reply:number){
    if(!reply)return 0
    const {board}=this,list=new Int32Array(256)
    board.make(move)
    let legal=false
    if(list.subarray(0,board.moves(list)).includes(reply)&&board.make(reply)){legal=true;board.unmake()}
    board.unmake()
    return legal?reply:0
  }
}

let engine:Search|undefined
export function searchChess(pos:Position,limits:Limits,options:SearchOptions){
  engine??=new Search()
  return engine.decide(pos,limits,options)
}

export function stageOf(n:number,draw:number){
  const stage=Math.floor(n/interval)
  return stage+(draw*interval<n%interval?1:0)
}

// The stage is drawn even when it is fixed. Every ID then uses the same
// random numbers for the rest of the move.
export function profileMove(pos:Position,n:number,options:SearchOptions){
  return searchChess(pos,chessStages[stageOf(n,options.random())],options)
}
