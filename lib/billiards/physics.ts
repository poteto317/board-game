// Server and browser replay the same shot, so this file uses only + - * / and
// square roots, whose results do not differ between JavaScript engines.
export const table={w:1000,h:500,r:15}
export type Point={x:number;y:number}
export type Balls=(Point|null)[]
export type Shot={dx:number;dy:number;power:number}
export type Trace={balls:Balls;potted:number[];first:number|null;frames:Balls[]}

export const pockets=[
  {x:0,y:0,reach:30},{x:500,y:0,reach:24},{x:1000,y:0,reach:30},
  {x:0,y:500,reach:30},{x:500,y:500,reach:24},{x:1000,y:500,reach:30}
]
// Distances are table units and time is one step of 1/240 second.
const topSpeed=8,drag=.0105,bounce=.8,elastic=.96,maxSteps=4800,frameSteps=4

type Body={id:number;x:number;y:number;vx:number;vy:number;down:boolean}

const sunk=(x:number,y:number)=>pockets.some(p=>(x-p.x)*(x-p.x)+(y-p.y)*(y-p.y)<p.reach*p.reach)

export function free(balls:Balls,at:Point,skip=-1){
  const {w,h,r}=table
  if(!(at.x>=r&&at.x<=w-r&&at.y>=r&&at.y<=h-r)||sunk(at.x,at.y))return false
  return balls.every((b,i)=>!b||i===skip||(b.x-at.x)*(b.x-at.x)+(b.y-at.y)*(b.y-at.y)>=4*r*r)
}

export function nearest(balls:Balls,at:Point):Point{
  if(free(balls,at))return {x:at.x,y:at.y}
  for(let d=6;d<=table.w;d+=6){
    let best:Point|undefined,size=Infinity
    for(let i=-d;i<=d;i+=6){
      for(const p of [{x:at.x+i,y:at.y-d},{x:at.x+i,y:at.y+d},{x:at.x-d,y:at.y+i},{x:at.x+d,y:at.y+i}]){
        const far=(p.x-at.x)*(p.x-at.x)+(p.y-at.y)*(p.y-at.y)
        if(far<size&&free(balls,p)){best=p;size=far}
      }
    }
    if(best)return best
  }
  return {x:at.x,y:at.y}
}

function roll(b:Body){
  const speed=Math.sqrt(b.vx*b.vx+b.vy*b.vy)
  if(speed<=drag){b.vx=0;b.vy=0;return}
  const keep=(speed-drag)/speed
  b.vx*=keep;b.vy*=keep
  b.x+=b.vx;b.y+=b.vy
}

function cushion(b:Body){
  const {w,h,r}=table
  if(b.x<r){b.x=r;b.vx=Math.abs(b.vx)*bounce}
  if(b.x>w-r){b.x=w-r;b.vx=-Math.abs(b.vx)*bounce}
  if(b.y<r){b.y=r;b.vy=Math.abs(b.vy)*bounce}
  if(b.y>h-r){b.y=h-r;b.vy=-Math.abs(b.vy)*bounce}
}

/** Separates two overlapping balls and exchanges speed along their centres. */
function collide(a:Body,b:Body){
  const x=b.x-a.x,y=b.y-a.y,gap=x*x+y*y,size=table.r*2
  if(gap>=size*size||gap===0)return false
  const d=Math.sqrt(gap),nx=x/d,ny=y/d,push=(size-d)/2
  a.x-=nx*push;a.y-=ny*push;b.x+=nx*push;b.y+=ny*push
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny
  if(closing>0){
    const j=closing*(1+elastic)/2
    a.vx-=j*nx;a.vy-=j*ny;b.vx+=j*nx;b.vy+=j*ny
  }
  return true
}

/**
 * How far back within the step two overlapping balls first touched, in steps.
 * The larger value is the earlier contact.
 */
function since(a:Body,b:Body){
  const x=b.x-a.x,y=b.y-a.y,u=b.vx-a.vx,v=b.vy-a.vy,size=table.r*2
  const gap=x*x+y*y-size*size,speed=u*u+v*v,closing=x*u+y*v
  if(gap>=0||speed===0)return -1
  // Solve |position - velocity * t| = one diameter for the positive t.
  return (closing+Math.sqrt(closing*closing-speed*gap))/speed
}

export function simulate(balls:Balls,shot:Shot,record=false):Trace{
  const bodies:Body[]=balls.flatMap((p,id)=>p?[{id,x:p.x,y:p.y,vx:0,vy:0,down:false}]:[])
  const cue=bodies.find(b=>b.id===0)
  if(cue){
    const speed=topSpeed*shot.power/100
    cue.vx=shot.dx*speed;cue.vy=shot.dy*speed
  }
  const potted:number[]=[],frames:Balls[]=[]
  let first:number|null=null
  const state=()=>{
    const out:Balls=Array(balls.length).fill(null)
    for(const b of bodies)if(!b.down)out[b.id]={x:b.x,y:b.y}
    return out
  }
  for(let step=0;step<maxSteps;step++){
    let moving=false
    const live=bodies.filter(b=>!b.down)
    for(const b of live){
      roll(b)
      if(sunk(b.x,b.y)){b.down=true;b.vx=0;b.vy=0;potted.push(b.id);continue}
      cushion(b)
      if(b.vx||b.vy)moving=true
    }
    // Several balls can overlap the cue in one step. The rules need the one it
    // reached first, so find it and resolve that contact before the others.
    const striker=first===null?live.find(b=>b.id===0&&!b.down):undefined
    if(striker){
      let hit:Body|undefined,earliest=-1
      for(const b of live){
        if(b===striker||b.down)continue
        const t=since(striker,b)
        if(t>earliest){earliest=t;hit=b}
      }
      if(hit&&collide(striker,hit)){
        first=hit.id
        cushion(striker);cushion(hit)
        moving=true
      }
    }
    for(let i=0;i<live.length;i++){
      const a=live[i]
      if(a.down)continue
      for(let j=i+1;j<live.length;j++){
        const b=live[j]
        if(b.down||!(a.vx||a.vy||b.vx||b.vy)||!collide(a,b))continue
        if(first===null&&(a.id===0||b.id===0))first=a.id||b.id
        cushion(a);cushion(b)
        moving=true
      }
    }
    if(!moving)break
    if(record&&step%frameSteps===0)frames.push(state())
  }
  const result=state()
  if(record)frames.push(result)
  return {balls:result,potted,first,frames}
}
