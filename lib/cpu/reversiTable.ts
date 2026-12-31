import type {Board} from './reversiBits.ts'

// A hit requires all four words. Hash collisions only evict old entries.
// The generation changes on every decision, so a warm worker and a fresh
// worker spend the same node budget on a position.
const slots=1<<16
const mask=slots-1
const stride=8

export class SearchTable {
  private rows=new Int32Array(stride*slots)
  private generation=0
  move=-1
  value=0

  reset(){
    if(++this.generation===0x7fffffff){
      this.rows.fill(0)
      this.generation=1
    }
  }

  slot({p,q,o,r}:Board){
    const key=Math.imul(p,0x45d9f3b)^Math.imul(q,0x27d4eb2d)^Math.imul(o,0x1b873593)^Math.imul(r,0x9e3779b1)
    return ((key^(key>>>16))&mask)*stride
  }

  probe(i:number,b:Board,depth:number,alpha:number,beta:number){
    this.move=-1
    const t=this.rows
    if(t[i]!==this.generation||t[i+1]!==b.p||t[i+2]!==b.q||t[i+3]!==b.o||t[i+4]!==b.r)return false
    this.move=t[i+5]&63
    if((t[i+5]>>>6)!==depth)return false
    this.value=t[i+6]
    return !t[i+7]||(t[i+7]>0?this.value>=beta:this.value<=alpha)
  }

  store(i:number,b:Board,depth:number,move:number,value:number,alpha:number,beta:number){
    const t=this.rows
    t[i]=this.generation
    t[i+1]=b.p;t[i+2]=b.q;t[i+3]=b.o;t[i+4]=b.r
    t[i+5]=(depth<<6)|move
    t[i+6]=value
    t[i+7]=value<=alpha?-1:value>=beta?1:0
  }
}
