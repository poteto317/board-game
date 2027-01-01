import {createHash} from 'node:crypto'
import {GoBoard} from '../../lib/cpu/goBoard.ts'
import {play} from '../../lib/game.ts'

// Decides which stones are dead when both CPUs have stopped. It plays every
// legal point that is not an eye with equal chance and shares no preference
// with the CPUs. The same board always gets the same answer.
export const referee={playouts:400}

function numbers(text){
  let s=createHash('sha256').update(text).digest().readInt32LE(0)||1
  return n=>{
    s^=s<<13;s^=s>>>17;s^=s<<5
    return Math.floor((s>>>0)/4294967296*n)
  }
}
function finish(b,below){
  for(let moves=3*b.shape.points.length,passes=0;moves&&passes<2;moves--){
    let p=0
    for(let k=0,i=below(b.openCount||1);k<b.openCount&&!p;k++,i++){
      const q=b.open[i%b.openCount]
      if(!b.eye(q,b.turn)&&b.legal(q))p=q
    }
    passes=p?0:passes+1
    b.play(p)
  }
}

export function deadStones(pos,{playouts}=referee){
  const {n,captures}=pos.go,start=new GoBoard(n).load(pos.cells,pos.turn,captures)
  const b=new GoBoard(n),own=new Int32Array(n*n),below=numbers(n+pos.cells.map(c=>c||'.').join(''))
  for(let t=0;t<playouts;t++){
    b.copy(start)
    // Either side may move first after the last two passes.
    if(t%2)b.play(0)
    finish(b,below)
    b.area(own)
  }
  // Stones of one chain live or die together.
  const sums=new Map(),chain=i=>start.head[start.shape.points[i]]
  pos.cells.forEach((c,i)=>{if(c)sums.set(chain(i),(sums.get(chain(i))??0)+(c==='b'?own[i]:-own[i]))})
  return pos.cells.flatMap((c,i)=>c&&sums.get(chain(i))<0?[i]:[])
}

// Mark the dead stones and agree, with the rules of the game.
export function settle(pos){
  for(const to of deadStones(pos))if(!pos.go.review.dead.includes(to))pos=play(pos,{control:'mark',to},0)
  for(const side of [0,1])pos=play(pos,{control:'accept',to:-1},side)
  return pos
}
