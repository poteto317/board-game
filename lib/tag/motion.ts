import {actors,edge,height,hz,radius,width,type ActorId,type Course,type Point} from './catalog.ts'

export type Input=Point&{dash:boolean}
export const stand:Input={x:0,y:0,dash:false}
export type Runner=Point&{
  actor:ActorId;angle:number;speed:number;stamina:number;dash:boolean;tired:boolean;rest:number
}
export function spawn(actor:ActorId,p:Point):Runner{
  return {actor,x:p.x,y:p.y,angle:0,speed:0,stamina:actors[actor].stamina,dash:false,tired:false,rest:0}
}
export const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
export function open(p:Point,c:Course,pad=radius){
  const m=edge+pad
  return p.x>=m&&p.x<=width-m&&p.y>=m&&p.y<=height-m&&!c.walls.some(w=>
    p.x>w.x-pad&&p.x<w.x+w.w+pad&&p.y>w.y-pad&&p.y<w.y+w.h+pad)
}

// Clip the segment against each wall, with the same clearance as movement.
// Touches only need line of sight, so the caller can pass a zero margin.
export function clearPath(a:Point,b:Point,c:Course,pad=radius){
  const dx=b.x-a.x,dy=b.y-a.y
  for(const w of c.walls){
    const x=w.x-pad,y=w.y-pad,right=w.x+w.w+pad,bottom=w.y+w.h+pad
    if(Math.max(a.x,b.x)<=x||Math.min(a.x,b.x)>=right||
       Math.max(a.y,b.y)<=y||Math.min(a.y,b.y)>=bottom)continue
    if(!dx||!dy)return false
    const x1=(x-a.x)/dx,x2=(right-a.x)/dx,y1=(y-a.y)/dy,y2=(bottom-a.y)/dy
    if(Math.max(Math.min(x1,x2),Math.min(y1,y2))<Math.min(Math.max(x1,x2),Math.max(y1,y2)))return false
  }
  return true
}

// The largest single step is shorter than the runner's radius. Resolve axes
// separately to retain motion parallel to a wall, including touching corners.
function slide(r:Runner,c:Course,dx:number,dy:number){
  const m=edge+radius
  let x=clamp(r.x+dx,m,width-m),y=clamp(r.y+dy,m,height-m)
  for(const w of c.walls){
    if(r.y<=w.y-radius||r.y>=w.y+w.h+radius)continue
    if(x>w.x-radius&&x<w.x+w.w+radius)x=dx>0?w.x-radius:w.x+w.w+radius
  }
  for(const w of c.walls){
    if(x<=w.x-radius||x>=w.x+w.w+radius)continue
    if(y>w.y-radius&&y<w.y+w.h+radius)y=dy>0?w.y-radius:w.y+w.h+radius
  }
  const moved=Math.hypot(x-r.x,y-r.y)
  r.x=x
  r.y=y
  return moved
}
export function recover(r:Runner){
  const max=actors[r.actor].stamina
  if(r.rest>0)r.rest--
  else r.stamina=Math.min(max,r.stamina+0.7)
  if(r.stamina>=max*0.3)r.tired=false
}
export function halt(r:Runner){
  r.speed=0
  r.dash=false
  recover(r)
}
export function move(r:Runner,input:Input,course:Course,it:boolean){
  const a=actors[r.actor],running=Math.hypot(input.x,input.y)>0.05
  const sprint=running&&input.dash&&!r.tired
  let target=0
  if(running){
    const delta=Math.atan2(input.y,input.x)-r.angle
    const turn=Math.atan2(Math.sin(delta),Math.cos(delta))
    const agility=a.turn/hz*Math.max(1,a.speed/Math.max(1,r.speed))
    r.angle=r.speed<18?Math.atan2(input.y,input.x):r.angle+clamp(turn,-agility,agility)
    // Brake into a hard reversal instead of circling forever around a target.
    const corner=r.speed>18&&Math.abs(turn)>0.64?Math.min(0.75,a.turn*23/a.speed):1
    target=a.speed*(it?1.115:1)*(sprint?1.4:1)*corner
  }
  r.speed+=clamp(target-r.speed,-1180/hz,a.accel/hz)
  const moved=slide(r,course,Math.cos(r.angle)*r.speed/hz,Math.sin(r.angle)*r.speed/hz)
  if(moved<0.001)r.speed=0
  r.dash=sprint&&moved>=0.001
  if(r.dash){
    r.stamina=Math.max(0,r.stamina-1)
    r.rest=12
    if(!r.stamina)r.tired=true
  }else recover(r)
}
