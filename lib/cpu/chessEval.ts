import {rays,knightMoves,kingMoves,pawn,knight,bishop,rook,queen,king,type ChessBoard} from './chessBoard.ts'

// Opening and endgame values are blended by the pieces left on the board.
export const worthOpening=[0,88,325,345,490,1010,0]
export const worthEnding=[0,112,300,325,540,980,0]
const phaseOf=[0,0,1,1,2,4,0]
const fullPhase=24

// Index both tables by type*64 + square, seen from White's side.
const opening=new Int16Array(7*64),ending=new Int16Array(7*64)
const advanceOpening=[0,0,2,8,18,32,48,0],advanceEnding=[0,0,6,15,32,58,92,0]
for(let s=0;s<64;s++){
  const x=s%8,rank=7-(s>>3)
  const file=3.5-Math.abs(x-3.5),row=3.5-Math.abs(rank-3.5),centre=file+row
  const middle=x===3||x===4
  const set=(type:number,a:number,b:number)=>{
    opening[type*64+s]=Math.round(worthOpening[type]+a)
    ending[type*64+s]=Math.round(worthEnding[type]+b)
  }
  set(pawn,advanceOpening[rank]+(rank===3||rank===4?file*7:file*2)-(middle&&rank===1?14:0),advanceEnding[rank])
  set(knight,centre*8-28-(rank===0?8:0),centre*6-18)
  set(bishop,centre*4-10-(rank===0?9:0),centre*3-9)
  set(rook,(rank===6?22:0)+(rank===0?file*3:0),rank===6?12:0)
  set(queen,centre*1.5-5-(rank>1&&rank<5?4:0),centre*5-15)
  set(king,(rank===0?(x===6||x===1||x===2?30:x===3||x===4||x===5?-8:12):-22*Math.min(rank,4)),centre*11-34)
}
const passedOpening=[0,2,4,8,18,38,64,0],passedEnding=[0,8,12,24,46,82,130,0]
const attackWeight=[0,0,18,18,34,60,0]

const pawnFiles=[new Uint8Array(10),new Uint8Array(10)]
// Highest and lowest rank reached by a pawn on each file, from its own side.
const front=[new Int8Array(10),new Int8Array(10)],rear=[new Int8Array(10),new Int8Array(10)]
const total=[0,0],late=[0,0],pressure=[0,0],attackers=[0,0],bishops=[0,0]
const zone=[new Uint8Array(64),new Uint8Array(64)]

export function evaluate(board:ChessBoard){
  const {cells,kings,turn}=board
  let phase=0
  for(let side=0;side<2;side++){
    total[side]=late[side]=pressure[side]=attackers[side]=bishops[side]=0
    pawnFiles[side].fill(0)
    front[side].fill(-1)
    rear[side].fill(8)
    zone[side].fill(0)
    const at=kings[side]
    zone[side][at]=1
    for(const s of kingMoves[at])zone[side][s]=1
  }
  for(let s=0;s<64;s++)if((cells[s]&7)===pawn){
    const side=cells[s]>>3,file=s%8+1,rank=side?s>>3:7-(s>>3)
    pawnFiles[side][file]++
    if(rank>front[side][file])front[side][file]=rank
    if(rank<rear[side][file])rear[side][file]=rank
  }
  for(let s=0;s<64;s++){
    const piece=cells[s]
    if(!piece)continue
    const side=piece>>3,other=1-side,type=piece&7,view=side?s^56:s
    let a=opening[type*64+view],b=ending[type*64+view]
    phase+=phaseOf[type]
    if(type===pawn){
      const file=s%8+1,rank=side?s>>3:7-(s>>3)
      const mine=pawnFiles[side],theirs=rear[other]
      if(!mine[file-1]&&!mine[file+1]){a-=11;b-=13}
      if(mine[file]>1){a-=6;b-=11}
      // The other side's ranks run the opposite way. A pawn is passed when
      // no enemy pawn on these three files still stands in front of it.
      if(theirs[file-1]>=7-rank&&theirs[file]>=7-rank&&theirs[file+1]>=7-rank){
        a+=passedOpening[rank]
        b+=passedEnding[rank]
        // Kings escort or stop passed pawns.
        const stop=s+(side?8:-8)
        const near=(k:number)=>Math.max(Math.abs(k%8-stop%8),Math.abs((k>>3)-(stop>>3)))
        b+=(near(kings[other])-near(kings[side]))*rank*2
        if(cells[stop])b-=rank*5
      }
    }else if(type===king){
      const file=s%8,ahead=side?8:-8
      for(let x=Math.max(0,file-1);x<=Math.min(7,file+1);x++){
        const one=(s&56)+x+ahead,two=one+ahead
        if(one>=0&&one<64&&cells[one]===pawn+8*side)a+=13
        else if(two>=0&&two<64&&cells[two]===pawn+8*side)a+=6
        else if(!pawnFiles[side][x+1])a-=14
      }
    }else{
      const target=zone[other]
      let mobility=0,hits=0
      if(type===knight)for(const to of knightMoves[s]){
        const c=cells[to]
        if(!c||c>>3!==side)mobility++
        hits+=target[to]
      }else for(let d=type===bishop?4:0;d<(type===rook?4:8);d++)for(const to of rays[s][d]){
        const c=cells[to]
        if(!c||c>>3!==side)mobility++
        hits+=target[to]
        if(c)break
      }
      if(hits){attackers[side]++;pressure[side]+=attackWeight[type]+hits*5}
      if(type===knight){a+=(mobility-4)*4;b+=(mobility-4)*4}
      else if(type===bishop){a+=(mobility-6)*4;b+=(mobility-6)*4;bishops[side]++}
      else if(type===rook){
        a+=(mobility-7)*2;b+=(mobility-7)*4
        const file=s%8+1
        if(!pawnFiles[side][file])a+=pawnFiles[other][file]?10:21
      }else{a+=mobility-13;b+=(mobility-13)*2}
    }
    total[side]+=a
    late[side]+=b
  }
  for(let side=0;side<2;side++){
    if(bishops[side]>1){total[side]+=28;late[side]+=42}
    if(attackers[side]>1)total[side]+=pressure[side]*Math.min(attackers[side],4)/5
  }
  const weight=Math.min(phase,fullPhase)
  const score=((total[turn]-total[1-turn])*weight+(late[turn]-late[1-turn])*(fullPhase-weight))/fullPhase
  return Math.round(score)+9
}
