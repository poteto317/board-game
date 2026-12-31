import {free,table,type Balls,type Point,type Shot} from '../../lib/billiards/physics.ts'
import {powerFor,type Stroke} from '../swipe.ts'
import {towards,type Direction} from './geometry.ts'

type Setup={balls:Balls;cue:Point|null;aim:Direction;portrait:boolean;placing:boolean;hint?:Shot}
type Action={kind:'hold'}|{kind:'place';point:Point}|{kind:'aim';aim:Direction}|{kind:'shoot';shot:Shot}

export function poolAction(stroke:Stroke,{balls,cue,aim,portrait,placing,hint}:Setup):Action{
  const {dx,dy,to,span,tap}=stroke
  const point=portrait?{x:table.w-to.y,y:to.x}:to
  if(!cue)return {kind:'hold'}
  if(placing)return free(balls,point,0)?{kind:'place',point}:{kind:'hold'}
  if(tap){
    if(Math.hypot(point.x-cue.x,point.y-cue.y)<table.r)return {kind:'hold'}
    const target=towards(cue,point)
    return target?{kind:'aim',aim:target}:{kind:'hold'}
  }

  const distance=Math.hypot(dx,dy)
  const power=powerFor(distance,span)
  if(!power)return {kind:'hold'}
  const x=(portrait?-dy:dx)/distance,y=(portrait?dx:dy)/distance
  // A forgiving lesson stroke, then a narrow detent on the pre-aimed line.
  if(hint&&x*hint.dx+y*hint.dy>=Math.cos(Math.PI/12))return {kind:'shoot',shot:{...hint,power:Math.max(power,hint.power)}}
  const aligned=x*aim.dx+y*aim.dy>=Math.cos(Math.PI/60)
  return {kind:'shoot',shot:{dx:aligned?aim.dx:x,dy:aligned?aim.dy:y,power}}
}
