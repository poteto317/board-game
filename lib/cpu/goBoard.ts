// A board for reading many games quickly. Points have a border of walls, so
// neighbours never need a range check. Chains keep the number, the sum and
// the sum of squares of their liberties: together these reveal a chain with
// a single liberty without listing any.
export const empty=0
const wall=3
const passMove=0

type Shape={n:number;w:number;size:number;points:Int16Array;index:Int16Array;line:Uint8Array}
const shapes=new Map<number,Shape>()
function shapeOf(n:number){
  let s=shapes.get(n)
  if(s)return s
  const w=n+2,size=w*w,points=new Int16Array(n*n),index=new Int16Array(size).fill(-1),line=new Uint8Array(size)
  for(let i=0;i<n*n;i++){
    const x=i%n,y=Math.floor(i/n),p=(y+1)*w+x+1
    points[i]=p;index[p]=i
    line[p]=Math.min(x,y,n-1-x,n-1-y)+1
  }
  s={n,w,size,points,index,line}
  shapes.set(n,s)
  return s
}

export class GoBoard {
  readonly shape:Shape
  readonly color:Uint8Array
  readonly head:Int16Array
  private readonly next:Int16Array
  readonly stones:Int16Array
  private readonly libs:Int16Array
  private readonly sum:Int32Array
  private readonly squares:Int32Array
  readonly open:Int16Array
  private readonly place:Int16Array
  private readonly mark:Int32Array
  private stamp=0
  openCount=0
  turn=1
  ko=0
  last=0
  // Stones played by Black minus stones played by White. Territory scoring
  // equals area scoring minus this difference.
  lead=0
  constructor(n:number){
    this.shape=shapeOf(n)
    const {size}=this.shape
    this.color=new Uint8Array(size);this.head=new Int16Array(size);this.next=new Int16Array(size)
    this.stones=new Int16Array(size);this.libs=new Int16Array(size)
    this.sum=new Int32Array(size);this.squares=new Int32Array(size)
    this.open=new Int16Array(n*n);this.place=new Int16Array(size);this.mark=new Int32Array(size)
  }
  copy(b:GoBoard){
    this.color.set(b.color);this.head.set(b.head);this.next.set(b.next);this.stones.set(b.stones)
    this.libs.set(b.libs);this.sum.set(b.sum);this.squares.set(b.squares);this.open.set(b.open);this.place.set(b.place)
    this.openCount=b.openCount;this.turn=b.turn;this.ko=b.ko;this.last=b.last;this.lead=b.lead
    return this
  }
  load(cells:readonly string[],turn:number,captures:readonly [number,number]){
    const {points}=this.shape,{color}=this
    color.fill(wall);this.openCount=0;this.ko=0;this.last=0;this.lead=captures[1]-captures[0]
    this.head.fill(0);this.libs.fill(0);this.sum.fill(0);this.squares.fill(0);this.stones.fill(0)
    for(const p of points){color[p]=empty;this.addOpen(p)}
    cells.forEach((c,i)=>{
      if(!c)return
      this.put(points[i],c==='b'?1:2)
      this.lead+=c==='b'?1:-1
    })
    this.turn=turn?2:1
    return this
  }
  // The rules remember the board before a capture of one stone. Taking the
  // capturing stone back at once is only forbidden if it stands alone.
  forbid(last:number,previous?:string){
    const {points}=this.shape
    if(last<0)return this
    this.last=points[last]
    if(!previous)return this
    const h=this.head[this.last]
    if(this.stones[h]===1&&this.libs[h]===1)this.ko=this.atari(this.last)
    return this
  }
  private addOpen(p:number){this.place[p]=this.openCount;this.open[this.openCount++]=p}
  private dropOpen(p:number){
    const at=this.place[p],q=this.open[--this.openCount]
    this.open[at]=q;this.place[q]=at
  }
  private gain(h:number,p:number){this.libs[h]++;this.sum[h]+=p;this.squares[h]+=p*p}
  private lose(h:number,p:number){this.libs[h]--;this.sum[h]-=p;this.squares[h]-=p*p}
  // The only liberty of a chain, or 0.
  atari(p:number){
    const h=this.head[p],k=this.libs[h],s=this.sum[h]
    return k&&k*this.squares[h]===s*s?s/k:0
  }
  private put(p:number,c:number){
    const {color,head,next,stones,shape:{w}}=this
    color[p]=c;this.dropOpen(p)
    let h=p
    head[p]=p;next[p]=p;stones[p]=1
    this.libs[p]=0;this.sum[p]=0;this.squares[p]=0
    for(let k=0;k<4;k++){
      const q=p+(k===0?1:k===1?-1:k===2?w:-w),v=color[q]
      if(v===empty)this.gain(h,q)
      else if(v!==wall){
        this.lose(head[q],p)
        if(v===c&&head[q]!==h){
          // Join the smaller chain to the larger one.
          let a=h,b=head[q]
          if(stones[a]<stones[b]){const t=a;a=b;b=t}
          let r=b
          do{head[r]=a;r=next[r]}while(r!==b)
          const t=next[a];next[a]=next[b];next[b]=t
          stones[a]+=stones[b]
          this.libs[a]+=this.libs[b];this.sum[a]+=this.sum[b];this.squares[a]+=this.squares[b]
          h=a
        }
      }
    }
    return h
  }
  private remove(h:number){
    const {color,head,next,shape:{w}}=this
    let p=h
    do{color[p]=empty;this.addOpen(p);p=next[p]}while(p!==h)
    do{
      for(let k=0;k<4;k++){
        const q=p+(k===0?1:k===1?-1:k===2?w:-w),v=color[q]
        if(v!==empty&&v!==wall)this.gain(head[q],p)
      }
      p=next[p]
    }while(p!==h)
  }
  legal(p:number){
    const {color,turn,shape:{w}}=this
    if(color[p]!==empty||p===this.ko)return false
    for(let k=0;k<4;k++){
      const q=p+(k===0?1:k===1?-1:k===2?w:-w),v=color[q]
      if(v===empty)return true
      if(v!==wall&&(v===turn)===!this.atari(q))return true
    }
    return false
  }
  play(p:number){
    const {color,turn,stones,shape:{w}}=this,enemy=3-turn
    this.ko=0;this.last=p
    if(p===passMove){this.turn=enemy;return 0}
    const h=this.put(p,turn)
    let taken=0,single=0
    for(let k=0;k<4;k++){
      const q=p+(k===0?1:k===1?-1:k===2?w:-w)
      if(color[q]===enemy&&!this.libs[this.head[q]]){
        const g=this.head[q]
        taken+=stones[g];single=q
        this.remove(g)
      }
    }
    if(taken===1&&stones[h]===1&&this.libs[h]===1)this.ko=single
    this.turn=enemy;this.lead+=turn===1?1:-1
    return taken
  }
  // A point that only its owner should leave open.
  eye(p:number,c:number){
    const {color,shape:{w}}=this
    for(let k=0;k<4;k++){
      const v=color[p+(k===0?1:k===1?-1:k===2?w:-w)]
      if(v!==c&&v!==wall)return false
    }
    let foes=0,walls=0
    for(let k=0;k<4;k++){
      const v=color[p+(k===0?1+w:k===1?1-w:k===2?w-1:-w-1)]
      if(v===wall)walls++
      else if(v!==c&&v!==empty)foes++
    }
    return foes<(walls?1:2)
  }
  // Liberties of the chain that a move at this point would make, up to a
  // limit. Captured stones count as new liberties.
  breath(p:number,limit:number){
    const {color,head,next,turn,mark,shape:{w}}=this,stamp=++this.stamp
    let count=0
    mark[p]=stamp
    for(let k=0;k<4;k++){
      const q=p+(k===0?1:k===1?-1:k===2?w:-w),v=color[q]
      if(v===empty||v===3-turn&&this.atari(q)){
        if(mark[q]!==stamp){mark[q]=stamp;if(++count>=limit)return count}
      }else if(v===turn){
        let r=q
        do{
          for(let j=0;j<4;j++){
            const s=r+(j===0?1:j===1?-1:j===2?w:-w)
            if(mark[s]===stamp)continue
            if(color[s]===empty||color[s]===3-turn&&this.atari(s)===p){mark[s]=stamp;if(++count>=limit)return count}
          }
          r=next[r]
        }while(r!==q&&head[r]===head[q])
      }
    }
    return count
  }
  // An enemy chain next to this chain that can be captured, as the point
  // that captures it, or 0.
  rescue(p:number){
    const {color,next,shape:{w}}=this,enemy=3-color[p]
    let r=p
    do{
      for(let k=0;k<4;k++){
        const q=r+(k===0?1:k===1?-1:k===2?w:-w)
        if(color[q]===enemy){const a=this.atari(q);if(a)return a}
      }
      r=next[r]
    }while(r!==p)
    return 0
  }
  // Stones and surrounded points: Black minus White. Only exact once both
  // sides have filled everything but their eyes.
  area(own?:Int32Array){
    const {color,shape:{points,w}}=this
    let total=0
    for(let i=0;i<points.length;i++){
      const p=points[i]
      let v=color[p]
      if(v===empty){
        const seen=1<<color[p+1]|1<<color[p-1]|1<<color[p+w]|1<<color[p-w]
        v=(seen&6)===2?1:(seen&6)===4?2:0
      }
      const d=v===1?1:v===2?-1:0
      total+=d
      if(own)own[i]+=d
    }
    return total
  }
}
