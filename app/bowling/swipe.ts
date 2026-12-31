import type {Shot} from '../../lib/bowling/physics.ts'
import {powerFor,type Stroke} from '../swipe.ts'
import {aimed,aimThrough,position,toLane,toScreen} from './projection.ts'

type Action={kind:'hold'}|{kind:'stand';x:number}|{kind:'aim';aim:number}|{kind:'throw';shot:Shot}

export function laneAction(stroke:Stroke,base:Shot,hint?:Shot):Action{
  const {from,to,dx,dy,span,tap}=stroke
  if(tap){
    const aim=aimThrough(base.x,toLane(to.x,to.y))
    return aim===null?{kind:'hold'}:{kind:'aim',aim}
  }

  // Resolve from the original position even if the finger moved sideways first.
  const up=-dy,power=powerFor(up,span)
  if(power&&Math.abs(dx)<=up){
    const slope=dx/up
    if(hint&&Math.abs(slope)<=.18)return {kind:'throw',shot:{...base,aim:hint.aim,power:hint.power}}
    const aim=Math.abs(slope)<=.045?base.aim:aimed(base.x+slope*32)
    return {kind:'throw',shot:{...base,aim,power}}
  }
  const ball=toScreen(base.x,0)
  if(Math.hypot(from.x-ball.x,from.y-ball.y)<17&&Math.abs(dx)>Math.abs(dy)&&Math.abs(dx)>=8){
    return {kind:'stand',x:position(toLane(ball.x+to.x-from.x,ball.y).x)}
  }
  return {kind:'hold'}
}
