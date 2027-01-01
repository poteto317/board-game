import type {Action} from '../game.ts'

// Squares follow the app's board: a8 is 0 and h1 is 63. White moves towards 0.
// A piece is its type, plus 8 for black. Zero is an empty square.
export const pawn=1,knight=2,bishop=3,rook=4,queen=5,king=6
const letters=' pnbrqk'
// from | to<<6 | promoted type<<12 | special<<15
const enPassant=1,castle=2,double=3
export const fromOf=(m:number)=>m&63
export const toOf=(m:number)=>m>>6&63
export const promotionOf=(m:number)=>m>>12&7
const specialOf=(m:number)=>m>>15

export function actionOf(m:number):Action{
  const promotion=promotionOf(m)
  return {from:fromOf(m),to:toOf(m),...(promotion?{promotion:letters[promotion]}:{})}
}

// Straight directions come first. Each ray lists its squares outwards.
const directions=[[0,-1],[-1,0],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]]
const jumps=[[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]]
const inside=(x:number,y:number)=>x>=0&&x<8&&y>=0&&y<8
function reach(square:number,[dx,dy]:number[],limit:number){
  const line:number[]=[]
  let x=square%8+dx,y=(square>>3)+dy
  while(inside(x,y)&&line.length<limit){line.push(y*8+x);x+=dx;y+=dy}
  return line
}
const squares=Array.from({length:64},(_,i)=>i)
export const rays=squares.map(s=>directions.map(d=>reach(s,d,7)))
export const knightMoves=squares.map(s=>jumps.flatMap(d=>reach(s,d,1)))
export const kingMoves=squares.map(s=>directions.flatMap(d=>reach(s,d,1)))
// Squares from which a pawn of the given side attacks this square.
const pawnSources=[1,-1].map(dy=>squares.map(s=>[[-1,dy],[1,dy]].flatMap(d=>reach(s,d,1))))

// Castling rights: white king/queen side 1/2, black 4/8. Moving from or
// capturing on one of these squares removes the matching rights.
const keeps=new Uint8Array(64).fill(15)
keeps[60]=12;keeps[63]=14;keeps[56]=13;keeps[4]=3;keeps[7]=11;keeps[0]=7

// Two 32-bit keys from a fixed xorshift sequence. The second follows from
// the first, so a pair tells no more positions apart than 32 bits can. Other
// keys would change the moves of published strategies.
const zobrist=new Int32Array(2*(16*64+16+8+1))
let seed=0x2545f491
for(let i=0;i<zobrist.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
  zobrist[i]=seed
}
const castlingKey=16*64,passantKey=castlingKey+16,turnKey=passantKey+8
const depthLimit=1024

export class ChessBoard {
  cells=new Uint8Array(64)
  turn=0
  castling=0
  passant=-1
  half=0
  lo=0
  hi=0
  readonly kings=new Uint8Array(2)
  private depth=0
  private readonly moved=new Int32Array(depthLimit)
  private readonly taken=new Uint8Array(depthLimit)
  private readonly state=new Int32Array(depthLimit*5)

  load(fen:string){
    const [placement,turn,castling,passant,half]=fen.split(' ')
    this.cells.fill(0)
    this.lo=this.hi=this.depth=0
    this.turn=turn==='b'?1:0
    let square=0
    for(const c of placement){
      if(c==='/')continue
      if(c>='1'&&c<='8'){square+=Number(c);continue}
      const type=letters.indexOf(c.toLowerCase()),side=c===c.toLowerCase()?1:0
      this.put(square,type+8*side)
      if(type===king)this.kings[side]=square
      square++
    }
    this.castling=0
    for(const [i,c] of [...'KQkq'].entries())if(castling.includes(c))this.castling|=1<<i
    this.key(castlingKey+this.castling)
    if(this.turn)this.key(turnKey)
    this.passant=-1
    // Some sources name the square after every double step. Like the game's
    // repetition count, only keep it when an en passant capture is legal.
    if(passant&&passant!=='-')this.allowPassant((8-Number(passant[1]))*8+passant.charCodeAt(0)-97)
    this.half=Number(half??0)
    return this
  }

  private key(i:number){this.lo^=zobrist[2*i];this.hi^=zobrist[2*i+1]}
  private put(square:number,piece:number){
    this.cells[square]=piece
    this.key(piece*64+square)
  }
  private remove(square:number){
    this.key(this.cells[square]*64+square)
    this.cells[square]=0
  }

  attacked(square:number,by:number){
    const {cells}=this,black=8*by
    for(const s of pawnSources[by][square])if(cells[s]===pawn+black)return true
    for(const s of knightMoves[square])if(cells[s]===knight+black)return true
    const lines=rays[square]
    for(let d=0;d<8;d++){
      const line=lines[d]
      for(let i=0;i<line.length;i++){
        const piece=cells[line[i]]
        if(!piece)continue
        if(piece>>3===by){
          const type=piece&7
          if(type===queen||type===(d<4?rook:bishop)||(i===0&&type===king))return true
        }
        break
      }
    }
    return false
  }
  inCheck(){return this.attacked(this.kings[this.turn],1-this.turn)}

  private allowPassant(square:number){
    const {cells,turn}=this
    const victim=square+(turn?-8:8)
    if(cells[square]||cells[victim]!==pawn+8*(1-turn))return
    for(const from of pawnSources[turn][square]){
      if(cells[from]!==pawn+8*turn)continue
      cells[from]=cells[victim]=0
      cells[square]=pawn+8*turn
      const legal=!this.inCheck()
      cells[from]=pawn+8*turn
      cells[victim]=pawn+8*(1-turn)
      cells[square]=0
      if(legal){
        this.passant=square
        this.key(passantKey+square%8)
        return
      }
    }
  }

  // Pseudo-legal moves. make() rejects those that expose the own king.
  // With capturesOnly the list has captures and promotions to a queen.
  moves(out:Int32Array,capturesOnly=false){
    const {cells,turn}=this,other=1-turn
    let n=0
    for(let from=0;from<64;from++){
      const piece=cells[from]
      if(!piece||piece>>3!==turn)continue
      const type=piece&7
      if(type===pawn){
        const step=turn?8:-8,to=from+step
        const last=turn?to>=56:to<8
        const add=(target:number)=>{
          const move=from|target<<6
          if(!last){out[n++]=move;return}
          out[n++]=move|queen<<12
          if(!capturesOnly)for(let p=rook;p>=knight;p--)out[n++]=move|p<<12
        }
        for(const target of pawnSources[other][from]){
          const victim=cells[target]
          if(victim&&victim>>3===other)add(target)
          else if(target===this.passant)out[n++]=from|target<<6|enPassant<<15
        }
        if(!cells[to]&&(last||!capturesOnly)){
          add(to)
          if(!capturesOnly&&from>>3===(turn?1:6)&&!cells[to+step])out[n++]=from|to+step<<6|double<<15
        }
      }else if(type===knight||type===king){
        for(const to of type===knight?knightMoves[from]:kingMoves[from]){
          const victim=cells[to]
          if(victim?victim>>3===other:!capturesOnly)out[n++]=from|to<<6
        }
      }else for(let d=type===bishop?4:0;d<(type===rook?4:8);d++)for(const to of rays[from][d]){
        const victim=cells[to]
        if(victim?victim>>3===other:!capturesOnly)out[n++]=from|to<<6
        if(victim)break
      }
    }
    if(!capturesOnly){
      const home=turn?4:60,rights=this.castling>>2*turn
      if(rights&1&&!cells[home+1]&&!cells[home+2]&&!this.attacked(home,other)&&!this.attacked(home+1,other))
        out[n++]=home|home+2<<6|castle<<15
      if(rights&2&&!cells[home-1]&&!cells[home-2]&&!cells[home-3]&&!this.attacked(home,other)&&!this.attacked(home-1,other))
        out[n++]=home|home-2<<6|castle<<15
    }
    return n
  }

  private push(move:number,victim:number){
    const {state}=this,at=this.depth*5
    state[at]=this.castling;state[at+1]=this.passant;state[at+2]=this.half
    state[at+3]=this.lo;state[at+4]=this.hi
    this.moved[this.depth]=move
    this.taken[this.depth++]=victim
  }
  private pass(){
    if(this.passant>=0)this.key(passantKey+this.passant%8)
    this.passant=-1
    this.turn=1-this.turn
    this.key(turnKey)
  }

  make(move:number){
    const {cells,turn}=this,from=fromOf(move),to=toOf(move),special=specialOf(move)
    const piece=cells[from],type=piece&7
    const target=special===enPassant?to+(turn?-8:8):to
    const victim=cells[target]
    this.push(move,victim)
    if(victim)this.remove(target)
    this.remove(from)
    const promotion=promotionOf(move)
    this.put(to,promotion?promotion+8*turn:piece)
    if(type===king)this.kings[turn]=to
    if(special===castle){
      const right=to>from
      const corner=right?to+1:to-2
      this.remove(corner)
      this.put(right?to-1:to+1,rook+8*turn)
    }
    const rights=this.castling&keeps[from]&keeps[to]
    if(rights!==this.castling){
      this.key(castlingKey+this.castling)
      this.castling=rights
      this.key(castlingKey+rights)
    }
    this.half=victim||type===pawn?0:this.half+1
    this.pass()
    if(this.attacked(this.kings[turn],1-turn)){this.unmake();return false}
    if(special===double)this.allowPassant((from+to)/2)
    return true
  }
  makeNull(){
    this.push(0,0)
    this.half++
    this.pass()
  }

  unmake(){
    const {cells,state}=this,at=--this.depth*5
    const move=this.moved[this.depth],victim=this.taken[this.depth]
    this.turn=1-this.turn
    this.castling=state[at];this.passant=state[at+1];this.half=state[at+2]
    this.lo=state[at+3];this.hi=state[at+4]
    if(!move)return
    const {turn}=this,from=fromOf(move),to=toOf(move),special=specialOf(move)
    const piece=promotionOf(move)?pawn+8*turn:cells[to]
    cells[to]=0
    cells[from]=piece
    if((piece&7)===king)this.kings[turn]=from
    if(victim)cells[special===enPassant?to+(turn?-8:8):to]=victim
    if(special===castle){
      const right=to>from
      cells[right?to-1:to+1]=0
      cells[right?to+1:to-2]=rook+8*turn
    }
  }

  // Match the rule used in the game: a lone minor piece, or any number of
  // bishops that all stand on squares of one colour.
  insufficient(){
    let minors=0,knights=0,shades=0
    for(let i=0;i<64;i++){
      const type=this.cells[i]&7
      if(!type||type===king)continue
      if(type!==knight&&type!==bishop)return false
      minors++
      if(type===knight)knights++
      else shades|=(i+(i>>3))%2?2:1
    }
    return minors<=1||(knights===0&&shades!==3)
  }
}
