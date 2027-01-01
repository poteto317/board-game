import {empty,type GoBoard} from './goBoard.ts'
import {shaped} from './goShapes.ts'

// One generator per search keeps playouts fast and repeatable. The tree draws
// from it too, so using it more or less often changes published strategies.
export class Dice {
  private s=1
  seed(random:()=>number){this.s=Math.floor(random()*0xffffffff)|0||1;return this}
  below(n:number){
    let s=this.s
    s^=s<<13;s^=s>>>17;s^=s<<5
    this.s=s
    return Math.floor((s>>>0)/4294967296*n)
  }
}

const around=new Int16Array(8)
// Answer the last move locally when something is at stake there, otherwise
// play anywhere that is legal and does not fill an eye.
function choose(b:GoBoard,dice:Dice):number{
  const {color,turn,last,shape:{w}}=b
  if(last&&color[last]!==empty){
    if(dice.below(10)){
      const a=b.atari(last)
      if(a&&b.legal(a))return a
      for(let k=0;k<4;k++){
        const q=last+(k===0?1:k===1?-1:k===2?w:-w)
        if(color[q]!==turn)continue
        const only=b.atari(q)
        if(!only)continue
        const take=b.rescue(q)
        if(take&&b.legal(take))return take
        if(b.legal(only)&&b.breath(only,2)>1)return only
      }
    }
    if(dice.below(20)){
      let n=0
      for(let k=0;k<8;k++){
        const q=last+(k<3?k-w-1:k===3?-1:k===4?1:k-6+w)
        if(color[q]===empty&&shaped(b,q)&&b.legal(q)&&b.breath(q,2)>1)around[n++]=q
      }
      if(n)return around[dice.below(n)]
    }
  }
  const {open,openCount}=b
  let i=dice.below(openCount)
  for(let k=0;k<openCount;k++){
    const p=open[i]
    if(!b.eye(p,turn)&&b.legal(p)&&(b.breath(p,2)>1||dice.below(6)===0||b.openCount<8))return p
    if(++i===openCount)i=0
  }
  return 0
}

// Play until both sides pass. Repeated captures could go on for ever, so a
// game also ends after three moves per point. "first" collects the colour
// that used each point first.
export function playout(b:GoBoard,dice:Dice,first?:Uint8Array){
  const limit=3*b.shape.points.length
  let passes=0
  for(let i=0;i<limit&&passes<2;i++){
    const p=choose(b,dice),c=b.turn
    if(p){passes=0;if(first&&!first[p])first[p]=c}
    else passes++
    b.play(p)
  }
}
