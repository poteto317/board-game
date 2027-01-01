import {gauges,kinds,orders,pack,shapes} from './gomokuShapes.ts'

const cells=225,size=15
const directions=[[1,0],[0,1],[1,1],[1,-1]] as const

// For every square and direction, the neighbours up to four steps away and
// the position of this square in their own line.
const near=Array.from({length:cells},(_,i)=>directions.map(([dx,dy])=>{
  const list:number[]=[]
  for(let step=-4;step<=4;step++){
    const x=i%size+step*dx,y=Math.floor(i/size)+step*dy
    if(!step||x<0||x>=size||y<0||y>=size)continue
    // Seen from there, this square lies at the opposite step.
    list.push(y*size+x,2*(-step<0?-step+4:-step+3))
  }
  return Int16Array.from(list)
}))
const edges=new Uint16Array(4*cells)
for(let i=0;i<cells;i++)directions.forEach(([dx,dy],d)=>{
  let bits=0
  for(let step=-4;step<=4;step++){
    if(!step)continue
    const x=i%size+step*dx,y=Math.floor(i/size)+step*dy
    if(x<0||x>=size||y<0||y>=size)bits|=3<<2*(step<0?step+4:step+3)
  }
  edges[4*i+d]=bits
})
const keys=new Int32Array(4*cells)
for(let i=0,seed=0x2545f491;i<keys.length;i++){
  seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5
  // The multiplications matter: without them the second half of a position
  // key would follow from the first.
  let mixed=Math.imul(seed^seed>>>16,0x45d9f3b)
  mixed=Math.imul(mixed^mixed>>>16,0x45d9f3b)
  keys[i]=mixed^mixed>>>16
}

// The board always knows the shapes of every empty square for both players.
// Adding or removing a stone only updates the lines that pass through it.
export class GomokuBoard {
  readonly stones=new Uint8Array(cells)
  // Indexed by 225 * player + square. Occupied squares are kept at zero.
  readonly kind=new Uint8Array(2*cells)
  readonly order=new Int16Array(2*cells)
  // How many empty squares each player has of every threat.
  readonly count=new Int16Array(16)
  readonly value=new Int32Array(2)
  turn=0
  ply=0
  lo=0
  hi=0
  private readonly lines=new Uint16Array(4*cells)
  private readonly packed=new Uint16Array(2*cells)

  load(stones:readonly string[],turn:number){
    this.stones.fill(0);this.lines.set(edges)
    this.ply=0
    stones.forEach((s,i)=>{
      if(!s)return
      this.stones[i]=s==='b'?1:2
      this.ply++
    })
    for(let i=0;i<cells;i++)if(this.stones[i])for(let d=0;d<4;d++){
      const list=near[i][d]
      for(let j=0;j<list.length;j+=2)this.lines[4*list[j]+d]|=this.stones[i]<<list[j+1]
    }
    this.turn=turn
    this.lo=turn?0x1b873593:0;this.hi=turn?0x2f6e2b1:0
    this.count.fill(0);this.value.fill(0);this.kind.fill(0);this.order.fill(0);this.packed.fill(0)
    for(let i=0;i<cells;i++){
      if(this.stones[i]){
        const at=4*i+2*(this.stones[i]-1)
        this.lo^=keys[at];this.hi^=keys[at+1]
      }else this.reveal(i)
    }
    return this
  }
  private add(at:number,player:number,key:number){
    const kind=kinds[key]
    this.packed[at]=key;this.kind[at]=kind;this.order[at]=orders[key]
    this.count[8*player+kind]++
    this.value[player]+=gauges[key]
  }
  private drop(at:number,player:number){
    this.count[8*player+this.kind[at]]--
    this.value[player]-=gauges[this.packed[at]]
  }
  private reveal(i:number){
    const a=this.lines[4*i],b=this.lines[4*i+1],c=this.lines[4*i+2],d=this.lines[4*i+3]
    for(let player=0;player<2;player++){
      const table=shapes[player]
      this.add(player*cells+i,player,pack(table[a],table[b],table[c],table[d]))
    }
  }
  private spread(i:number,stone:number){
    const {stones,lines,packed}=this
    for(let d=0;d<4;d++){
      const list=near[i][d],shift=4*d
      for(let j=0;j<list.length;j+=2){
        const n=list[j],bits=lines[4*n+d]^=stone<<list[j+1]
        if(stones[n])continue
        for(let player=0,at=n;player<2;player++,at+=cells){
          const old=packed[at],next=old&~(15<<shift)|shapes[player][bits]<<shift
          if(next===old)continue
          this.drop(at,player)
          this.add(at,player,next)
        }
      }
    }
  }
  private flip(i:number,player:number){
    const at=4*i+2*player
    this.lo^=keys[at]^0x1b873593;this.hi^=keys[at+1]^0x2f6e2b1
  }
  play(i:number){
    const player=this.turn
    for(let p=0,at=i;p<2;p++,at+=cells){
      this.drop(at,p)
      this.kind[at]=0;this.order[at]=0;this.packed[at]=0
    }
    this.stones[i]=player+1
    this.spread(i,player+1)
    this.flip(i,player)
    this.turn=1-player;this.ply++
  }
  undo(i:number){
    const player=this.stones[i]-1
    this.stones[i]=0
    this.spread(i,player+1)
    this.reveal(i)
    this.flip(i,player)
    this.turn=player;this.ply--
  }
  // The first empty square where this player has at least the given threat.
  // Published strategies depend on this order.
  find(player:number,least:number){
    const from=player*cells
    for(let i=0;i<cells;i++)if(this.kind[from+i]>=least)return i
    return -1
  }
}
