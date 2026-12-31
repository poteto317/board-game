import type {Position} from '../game.ts'

// A square uses the bit with the same index. Split at 32 so all shifts
// stay on native JS integers, including in the offline WebView.
export function count(bits:number){
  bits-=bits>>>1&0x55555555
  bits=(bits&0x33333333)+(bits>>>2&0x33333333)
  return Math.imul((bits+(bits>>>4))&0x0f0f0f0f,0x01010101)>>>24
}

const directions=[1,7,8,9]
const lowRay=new Int32Array(64*8),highRay=new Int32Array(64*8)
for(let to=0;to<64;to++){
  for(let k=0;k<8;k++){
    const step=directions[k&3]*(k<4?1:-1)
    for(let i=to+step;i>=0&&i<64&&Math.abs((i&7)-((i-step)&7))<=1;i+=step){
      const ray=i<32?lowRay:highRay
      ray[8*to+k]|=1<<i
    }
  }
}

// P,Q are the two halves for the player to move; O,R for the opponent.
// A child always changes perspective, even when its move set is empty.
export class Board {
  p=0;q=0;o=0;r=0
  low=0;high=0

  load({cells,turn}:Position){
    let p=0,q=0,o=0,r=0
    const own=turn===0?'b':'w'
    for(let i=0;i<32;i++){
      if(cells[i]===own)p|=1<<i
      else if(cells[i])o|=1<<i
      if(cells[i+32]===own)q|=1<<i
      else if(cells[i+32])r|=1<<i
    }
    this.set(p,q,o,r)
    return this
  }

  // Propagate a run of opposing discs 1, 2, 4 and finally 6 squares.
  // Excluding edge files as intermediate discs prevents horizontal wraps.
  set(p:number,q:number,o:number,r:number){
    this.p=p;this.q=q;this.o=o;this.r=r
    let low=0,high=0
    for(let i=0;i<4;i++){
      const d=directions[i],mask=d===8?-1:0x7e7e7e7e
      const a=o&mask,b=r&mask
      let x=a&(p<<d),y=b&((q<<d)|(p>>>(32-d)))
      const left=a&(a<<d),up=b&((b<<d)|(a>>>(32-d)))
      y|=b&((y<<d)|(x>>>(32-d)))
      x|=a&(x<<d)
      const two=2*d,back=32-two
      y|=up&((y<<two)|(x>>>back))
      x|=left&(x<<two)
      y|=up&((y<<two)|(x>>>back))
      x|=left&(x<<two)
      low|=x<<d
      high|=(y<<d)|(x>>>(32-d))

      x=a&((p>>>d)|(q<<(32-d)));y=b&(q>>>d)
      const right=a&((a>>>d)|(b<<(32-d))),down=b&(b>>>d)
      x|=a&((x>>>d)|(y<<(32-d)))
      y|=b&(y>>>d)
      x|=right&((x>>>two)|(y<<back))
      y|=down&(y>>>two)
      x|=right&((x>>>two)|(y<<back))
      y|=down&(y>>>two)
      low|=(x>>>d)|(y<<(32-d))
      high|=y>>>d
    }
    this.low=low&~(p|o)
    this.high=high&~(q|r)
  }

  // Only called for a bit in the move set. Find the first non-opponent
  // square on each ray. The prefix flips iff that square is ours.
  play(to:number,next:Board){
    const {p,q,o,r}=this
    let lo=0,hi=0
    const start=to*8
    for(let i=start;i<start+4;i++){
      const a=lowRay[i],b=highRay[i],x=a&~o,y=b&~r
      if(x){
        const stop=x&-x
        if(stop&p)lo|=(stop-1)&a
      }else if(y){
        const stop=y&-y
        if(stop&q){lo|=a;hi|=(stop-1)&b}
      }
    }
    for(let i=start+4;i<start+8;i++){
      const a=lowRay[i],b=highRay[i],x=a&~o,y=b&~r
      if(y){
        const stop=1<<(31-Math.clz32(y))
        if(stop&q)hi|=(-2*stop)&b
      }else if(x){
        const stop=1<<(31-Math.clz32(x))
        if(stop&p){lo|=(-2*stop)&a;hi|=b}
      }
    }
    next.set(o^lo,r^hi,p|lo|(to<32?1<<to:0),q|hi|(to<32?0:1<<to))
  }
}
