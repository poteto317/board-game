export type Point={x:number;y:number}
export type Body=Point&{vx:number;vy:number}
export type Side=0|1
export type Field={puck:Body;pads:[Body,Body];solo:boolean}
export type Targets=[Point|null,Point|null]
export type Hit=(x:number,y:number,force:number,kind:'rail'|'pad')=>void

// Logical units and seconds. The fastest pad and puck close by less than
// 13 units per step, well below the 55 unit combined contact radius.
export const W=520,H=900,goalHalf=104,puckR=19,padR=36
export const dt=1/240,playerSpeed=1600,puckSpeed=1450
export const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
const body=(y:number):Body=>({x:W/2,y,vx:0,vy:0})
export function field():Field{
  return {puck:body(H/2),pads:[body(H-124),body(124)],solo:false}
}

function confine(p:Body,side:Side){
  p.x=clamp(p.x,padR,W-padR)
  p.y=side?clamp(p.y,padR,H/2-padR):clamp(p.y,H/2+padR,H-padR)
}

function follow(p:Body,side:Side,to:Point|null,speed:number){
  const x=p.x,y=p.y
  if(to){
    p.x=to.x;p.y=to.y
    confine(p,side)
    const dx=p.x-x,dy=p.y-y
    const scale=Math.min(1,speed*dt/(Math.hypot(dx,dy)||1))
    p.x=x+dx*scale;p.y=y+dy*scale
  }
  p.vx=(p.x-x)/dt;p.vy=(p.y-y)/dt
}

function limit(p:Body){
  const speed=Math.hypot(p.vx,p.vy)
  if(speed>puckSpeed){
    p.vx*=puckSpeed/speed;p.vy*=puckSpeed/speed
  }
}

function bounce(p:Body,nx:number,ny:number,hit?:Hit,pad?:Body){
  const approach=((pad?.vx??0)-p.vx)*nx+((pad?.vy??0)-p.vy)*ny
  if(approach<=0)return
  const impulse=approach*(pad?1.87:1.96)
  p.vx+=nx*impulse;p.vy+=ny*impulse
  hit?.(p.x-nx*puckR,p.y-ny*puckR,approach,pad?'pad':'rail')
}

// A fast diagonal shot can cross the back of the post in one tick.
// Trace that short segment to the rounded post or to the scoring plane
// instead of projecting the puck all the way back onto the playing side.
function behindPost(p:Body,x0:number,y0:number,post:number,end:number,hit?:Hit){
  const x=x0-post,y=y0-end,dx=p.x-x0,dy=p.y-y0
  const a=dx*dx+dy*dy,b=x*dx+y*dy,c=x*x+y*y-puckR*puckR
  const discriminant=b*b-a*c
  if(b<0&&discriminant>=0){
    const t=Math.max(0,(-b-Math.sqrt(discriminant))/a)
    if(t<=1){
      const nx=(x+t*dx)/puckR,ny=(y+t*dy)/puckR
      p.x=post+nx*puckR;p.y=end+ny*puckR
      bounce(p,nx,ny,hit)
      return
    }
  }
  const line=end===0?-puckR:H+puckR
  const cross=dy?(line-y0)/dy:0
  p.x=x0+dx*clamp(cross,0,1)
  p.y=line
}

function rails(p:Body,x0:number,y0:number,hit?:Hit){
  if(p.x<puckR||p.x>W-puckR){
    p.x=clamp(p.x,puckR,W-puckR)
    bounce(p,p.x===puckR?1:-1,0,hit)
  }
  if(p.y>=puckR&&p.y<=H-puckR)return
  const top=p.y<H/2,end=top?0:H
  // The two end segments stop at the posts. Resolve the nearest point
  // on the segment, so glancing shots can still roll into the goal.
  const dx=p.x-W/2
  if(Math.abs(dx)>=goalHalf){
    if((top?p.y<0:p.y>H)&&Math.abs(x0-W/2)<goalHalf){
      return behindPost(p,x0,y0,W/2+Math.sign(dx)*goalHalf,end,hit)
    }
    p.y=top?puckR:H-puckR
    bounce(p,0,top?1:-1,hit)
  }else if(Math.abs(dx)>goalHalf-puckR){
    const post=W/2+Math.sign(dx)*goalHalf
    const x=p.x-post,y=p.y-end,d=Math.hypot(x,y)
    if(d<puckR){
      const nx=x/d,ny=y/d
      p.x=post+nx*puckR;p.y=end+ny*puckR
      bounce(p,nx,ny,hit)
    }
  }
}

const reach=padR+puckR

// Projecting one contact onto the other would bury the puck in the
// first mallet. Check both orders before moving either player.
function presses(p:Body,a:Body,b:Body){
  const dx=p.x-a.x,dy=p.y-a.y,d=Math.hypot(dx,dy)
  if(d>=reach||!d)return false
  const x=clamp(a.x+dx*reach/d,puckR,W-puckR)
  return Math.hypot(x-b.x,a.y+dy*reach/d-b.y)<reach
}

function pinch(p:Body,blue:Body,red:Body,x0:number,y0:number,hit?:Hit){
  if(blue.y-red.y>=2*reach)return false
  if(!presses(p,blue,red)&&!presses(p,red,blue))return false
  // At the puck's current x, split the pressure equally. Pad centers
  // stay on their own sides. Any excess travel goes back to the pads.
  const span=(pad:Body)=>Math.sqrt(Math.max(0,reach**2-(p.x-pad.x)**2))
  const bottom=span(blue),top=span(red)
  const middle=(blue.y-bottom+red.y+top)/2
  const travel=Math.sqrt(Math.max(0,(puckSpeed*dt)**2-(p.x-x0)**2))
  p.y=clamp(middle,y0-travel,y0+travel)
  // The vertical motion is constrained. Both impacts can still send
  // the puck out sideways, using the same incoming velocity for each.
  function push(pad:Body,y:number){
    const distanceBefore=Math.hypot(x0-pad.x+pad.vx*dt,y0-pad.y+pad.vy*dt)
    pad.y=y
    const nx=(p.x-pad.x)/reach,ny=(p.y-pad.y)/reach
    if(nx*nx+ny*ny>1+1e-8)return 0
    const force=(pad.vx-p.vx)*nx+(pad.vy-p.vy)*ny
    if(force<=0)return 0
    if(distanceBefore>reach+1e-6)hit?.(p.x-nx*puckR,p.y-ny*puckR,force,'pad')
    return nx*force
  }
  p.vx+=push(blue,Math.max(blue.y,p.y+bottom))+push(red,Math.min(red.y,p.y-top))
  p.vy=(p.y-y0)/dt
  return true
}

function contact(p:Body,pad:Body,side:Side,hit?:Hit){
  const dx=p.x-pad.x,dy=p.y-pad.y,r=reach
  const d=Math.hypot(dx,dy)
  if(d>=r)return
  const nx=d?dx/d:0,ny=d?dy/d:side?1:-1
  const x0=p.x,y0=p.y
  p.x=pad.x+nx*r;p.y=pad.y+ny*r
  bounce(p,nx,ny,hit,pad)
  rails(p,x0,y0,hit)
  // A striker cannot force the puck through a wall. Give the striker
  // the remaining displacement when there is no room for the puck.
  const gap=Math.hypot(p.x-pad.x,p.y-pad.y)
  if(gap<r){
    // The wall may have changed the normal since the first impact.
    const scale=gap?(r-gap)/gap:0
    pad.x+=(pad.x-p.x)*scale;pad.y+=(pad.y-p.y)*scale
    confine(pad,side)
  }
}

export function integrate(f:Field,targets:Targets,speeds:[number,number],hit?:Hit):Side|undefined{
  const {puck:p,pads}=f
  follow(pads[0],0,targets[0],speeds[0])
  if(!f.solo)follow(pads[1],1,targets[1],speeds[1])
  p.vx*=1-.13*dt;p.vy*=1-.13*dt
  const x0=p.x,y0=p.y
  p.x+=p.vx*dt;p.y+=p.vy*dt
  rails(p,x0,y0,hit)
  if(f.solo||!pinch(p,pads[0],pads[1],x0,y0,hit)){
    contact(p,pads[0],0,hit)
    if(!f.solo)contact(p,pads[1],1,hit)
  }
  limit(p)
  if(p.y<=-puckR)return 0
  if(p.y>=H+puckR)return 1
}
