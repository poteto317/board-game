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

// Even if the endpoint is outside, the segment may pass just inside
// the circle before another collision shortens this step.
function approachFraction(x:number,y:number,dx:number,dy:number){
  const b=x*dx+y*dy
  if(b>=0)return 1
  const c=x*x+y*y-reach**2
  if(c<=0)return 0
  const disc=b*b-(dx*dx+dy*dy)*c
  return disc<=0?1:Math.min(1,c/(-b+Math.sqrt(disc)))
}

function freeTravel(p:Point,x0:number,y0:number,pad:Body){
  return approachFraction(x0-pad.x+pad.vx*dt,y0-pad.y+pad.vy*dt,p.x-x0,p.y-y0)
}

// A contact can stop a pad partway along its intended path, but cannot
// make a stationary pad move or put either player across the center line.
function stopAtPuck(p:Point,pad:Body){
  const dx=pad.vx*dt,dy=pad.vy*dt
  const t=approachFraction(pad.x-dx-p.x,pad.y-dy-p.y,dx,dy)
  pad.x-=(1-t)*dx;pad.y-=(1-t)*dy
  pad.vx*=t;pad.vy*=t
}

function pinch(p:Body,blue:Body,red:Body,x0:number,y0:number,hit?:Hit){
  // A rail can redirect a correction into the opposite pad. Include
  // every pad within one step of contact before resolving either one.
  const near=reach+(playerSpeed+puckSpeed)*dt
  if(blue.y-red.y>2*near)return false
  const db=Math.hypot(p.x-blue.x,p.y-blue.y),dr=Math.hypot(p.x-red.x,p.y-red.y)
  if(Math.min(db,dr)>=reach||Math.max(db,dr)>near)return false
  // Pressing from opposite halves centers the puck between the two
  // leading edges, within the remaining distance of this time step.
  if(db+dr<2*reach&&blue.vy<0&&red.vy>0){
    const span=(pad:Body)=>Math.sqrt(Math.max(0,reach**2-(p.x-pad.x)**2))
    const mid=(blue.y-span(blue)+red.y+span(red))/2
    const travel=Math.sqrt(Math.max(0,(puckSpeed*dt)**2-(p.x-x0)**2))
    p.y=clamp(mid,y0-travel,y0+travel)
  }
  // Back up the puck before either starting position is invaded. Then
  // let each player advance only up to that point, on the original path.
  const t=Math.min(freeTravel(p,x0,y0,blue),freeTravel(p,x0,y0,red))
  p.x=x0+(p.x-x0)*t
  p.y=y0+(p.y-y0)*t
  function pressure(pad:Body){
    const before=Math.hypot(x0-pad.x+pad.vx*dt,y0-pad.y+pad.vy*dt)
    const {vx,vy}=pad
    stopAtPuck(p,pad)
    const nx=(p.x-pad.x)/reach,ny=(p.y-pad.y)/reach
    if(nx*nx+ny*ny>1+1e-8)return null
    const force=Math.max(0,(vx-p.vx)*nx+(vy-p.vy)*ny)
    if(force&&before>reach+1e-6)hit?.(p.x-nx*puckR,p.y-ny*puckR,force,'pad')
    return {x:nx*force,y:ny*force}
  }
  const a=pressure(blue),b=pressure(red)
  if(a&&b){
    // Opposing pads constrain the vertical motion. Off-center hits
    // still have a lateral impulse that can release the puck.
    p.vx+=a.x+b.x
    p.vy=(blue.vy+red.vy)/2
  }else{
    const impulse=a??b
    if(impulse){p.vx+=1.87*impulse.x;p.vy+=1.87*impulse.y}
  }
  return true
}

function contact(p:Body,pad:Body,side:Side,startX:number,startY:number,hit?:Hit){
  const dx=p.x-pad.x,dy=p.y-pad.y,r=reach
  const d=Math.hypot(dx,dy)
  if(d>=r)return
  const nx=d?dx/d:0,ny=d?dy/d:side?1:-1
  const x0=p.x,y0=p.y
  p.x=pad.x+nx*r;p.y=pad.y+ny*r
  bounce(p,nx,ny,hit,pad)
  rails(p,x0,y0,hit)
  // A rail can cancel part of the separation. Limit the two paths
  // independently so resolving the wall cannot violate the center line.
  if(Math.hypot(p.x-pad.x,p.y-pad.y)<r-1e-8){
    const t=freeTravel(p,startX,startY,pad)
    p.x=startX+(p.x-startX)*t
    p.y=startY+(p.y-startY)*t
    stopAtPuck(p,pad)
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
    contact(p,pads[0],0,x0,y0,hit)
    if(!f.solo)contact(p,pads[1],1,x0,y0,hit)
  }
  limit(p)
  if(p.y<=-puckR)return 0
  if(p.y>=H+puckR)return 1
}
