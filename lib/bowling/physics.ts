// Server and browser replay the same throw, so this file uses only + - * / and
// square roots, whose results do not differ between JavaScript engines.
export const lane={half:21,head:720,end:800,ball:4.3,pin:2.4}
// How far to either side a player may stand and aim.
export const limits={x:18,aim:21}
export const clamp=(value:number,limit:number)=>Math.max(-limit,Math.min(limit,value))
const row=10.392304845413264
export const spots=[0,1,2,3].flatMap(r=>Array.from({length:r+1},(_,i)=>({x:(i-r/2)*12,y:lane.head+r*row})))

export type Shot={x:number;aim:number;curve:number;power:number}
export type Frame={ball:{x:number;y:number}|null;pins:({x:number;y:number;down:boolean}|null)[]}
export type Trace={down:number[];gutter:boolean;frames:Frame[]}

// Distances are inches and time is one step of 1/240 second.
const hookFrom=lane.head*.4,hook=.00019,ballMass=9,pinMass=1.5,bounce=.65,drag=.011
const lying=4.2,tip=1.5,maxSteps=4000,frameSteps=4

type Body={id:number;x:number;y:number;vx:number;vy:number;mass:number;down:boolean;live:boolean;home:{x:number;y:number}}

function thrown(shot:Shot):Body{
  const vy=.9+shot.power*.009
  return {id:-1,x:shot.x,y:0,vx:vy*(shot.aim-shot.x)/lane.head,vy,mass:ballMass,down:false,live:true,home:{x:0,y:0}}
}

// Returns true when the ball has just left the lane in front of the pins.
function advance(ball:Body,curve:number){
  if(ball.y>hookFrom)ball.vx+=hook*curve/100
  ball.x+=ball.vx;ball.y+=ball.vy
  return (ball.x>lane.half||ball.x<-lane.half)&&ball.y<lane.head
}

/** The planned line of the ball, without pins. */
export function path(shot:Shot){
  const ball=thrown(shot),points=[{x:ball.x,y:ball.y}]
  for(let step=1;ball.y<lane.head&&step<maxSteps;step++){
    const out=advance(ball,shot.curve)
    if(step%24===0||out||ball.y>=lane.head)points.push({x:ball.x,y:ball.y})
    if(out)break
  }
  return points
}

const reach=(b:Body)=>b.id<0?lane.ball:b.down&&(b.vx||b.vy)?lying:lane.pin

/** How far back within the step two overlapping bodies first touched. */
function since(a:Body,b:Body){
  const x=b.x-a.x,y=b.y-a.y,u=b.vx-a.vx,v=b.vy-a.vy,size=reach(a)+reach(b)
  const gap=x*x+y*y-size*size,speed=u*u+v*v,closing=x*u+y*v
  if(gap>=0)return -1
  return speed?(closing+Math.sqrt(closing*closing-speed*gap))/speed:0
}

function collide(a:Body,b:Body){
  const x=b.x-a.x,y=b.y-a.y,size=reach(a)+reach(b),d=Math.sqrt(x*x+y*y)
  if(d>=size||d===0)return
  const nx=x/d,ny=y/d,push=size-d,share=b.mass/(a.mass+b.mass)
  a.x-=nx*push*share;a.y-=ny*push*share;b.x+=nx*push*(1-share);b.y+=ny*push*(1-share)
  const closing=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny
  if(closing<=0)return
  const j=closing*(1+bounce)/(1/a.mass+1/b.mass)
  a.vx-=j/a.mass*nx;a.vy-=j/a.mass*ny;b.vx+=j/b.mass*nx;b.vy+=j/b.mass*ny
}

function slide(pin:Body){
  const speed=Math.sqrt(pin.vx*pin.vx+pin.vy*pin.vy)
  if(speed<=drag){pin.vx=0;pin.vy=0;return}
  const keep=(speed-drag)/speed
  pin.vx*=keep;pin.vy*=keep
  pin.x+=pin.vx;pin.y+=pin.vy
}

export function roll(standing:boolean[],shot:Shot,record=false,layout:readonly {x:number;y:number}[]=spots):Trace{
  const ball=thrown(shot)
  const pins:Body[]=layout.flatMap((home,id)=>standing[id]?
    [{id,x:home.x,y:home.y,vx:0,vy:0,mass:pinMass,down:false,live:true,home}]:[])
  const bodies=[ball,...pins]
  const frames:Frame[]=[]
  let gutter=false
  const snapshot=():Frame=>{
    const shown:Frame['pins']=Array(layout.length).fill(null)
    for(const p of pins)shown[p.id]={x:p.x,y:p.y,down:p.down}
    return {ball:ball.live?{x:ball.x,y:ball.y}:null,pins:shown}
  }
  for(let step=0;step<maxSteps;step++){
    if(ball.live){
      if(gutter){
        ball.y+=ball.vy
      }else if(advance(ball,shot.curve)){
        gutter=true
        ball.x=ball.x>0?lane.half+lane.ball:-lane.half-lane.ball
      }
      if(ball.y>lane.end||ball.vy<.05)ball.live=false
    }
    let moving=ball.live
    for(const pin of pins){
      slide(pin)
      if(pin.vx||pin.vy)moving=true
    }
    // Resolve overlaps in the order the bodies actually touched.
    const touching:{a:Body;b:Body;t:number}[]=[]
    for(let i=0;i<bodies.length;i++){
      const a=bodies[i]
      if(i===0&&(!a.live||gutter))continue
      for(let j=i+1;j<bodies.length;j++){
        const t=since(a,bodies[j])
        if(t>=0)touching.push({a,b:bodies[j],t})
      }
    }
    touching.sort((p,q)=>q.t-p.t)
    for(const {a,b} of touching){collide(a,b);moving=true}
    for(const pin of pins){
      const x=pin.x-pin.home.x,y=pin.y-pin.home.y
      if(x*x+y*y>=tip*tip)pin.down=true
    }
    if(record&&step%frameSteps===0)frames.push(snapshot())
    if(!moving)break
  }
  if(record)frames.push(snapshot())
  return {down:pins.filter(p=>p.down).map(p=>p.id),gutter,frames}
}
