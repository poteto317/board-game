import {table,type Balls,type Point} from '../../lib/billiards/physics.ts'

export type Direction={dx:number;dy:number}

export function towards(from:Point,to:Point):Direction|undefined{
  const x=to.x-from.x,y=to.y-from.y,d=Math.hypot(x,y)
  return d<1?undefined:{dx:x/d,dy:y/d}
}

export function turn({dx,dy}:Direction,degrees:number):Direction{
  const a=Math.atan2(dy,dx)+degrees*Math.PI/180
  return {dx:Math.cos(a),dy:Math.sin(a)}
}

/** Where the cue ball first touches a ball or a cushion along the aim. */
export function guide(balls:Balls,cue:Point,{dx,dy}:Direction){
  const {w,h,r}=table
  let far=Math.min(
    dx>0?(w-r-cue.x)/dx:dx<0?(r-cue.x)/dx:Infinity,
    dy>0?(h-r-cue.y)/dy:dy<0?(r-cue.y)/dy:Infinity)
  let target:Point|null=null
  for(const b of balls.slice(1)){
    if(!b)continue
    const x=b.x-cue.x,y=b.y-cue.y,along=x*dx+y*dy,off=x*x+y*y-along*along
    if(along<=0||off>=4*r*r)continue
    const hit=along-Math.sqrt(4*r*r-off)
    if(hit<far){far=hit;target=b}
  }
  return {x:cue.x+dx*far,y:cue.y+dy*far,target}
}
