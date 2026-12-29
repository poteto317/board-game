import type {Level} from '../cpu/level.ts'
import {actors,courses,hz,type Point} from './catalog.ts'
import {clearPath,distance,open,stand,type Input} from './motion.ts'
import type {Match,PlayerState} from './match.ts'
import {gap,routes} from './routes.ts'

const skill={
  easy:{interval:11,lead:0,alert:153,reserve:0.54},
  normal:{interval:6,lead:0.24,alert:228,reserve:0.32},
  hard:{interval:3,lead:0.42,alert:284,reserve:0.18}
}
type Skill=typeof skill[Level]
type Pursuit={seat:number;cost:number;tick:number}
type Brain={pursuit?:Pursuit;it:number;next:number;target:Point;dash:boolean;last:Point;stalled:number}
export function brain():Brain{
  return {it:-1,next:0,target:{x:0,y:0},dash:false,last:{x:0,y:0},stalled:0}
}
function predict(r:PlayerState,s:Skill){
  return {x:r.x+Math.cos(r.angle)*r.speed*s.lead,y:r.y+Math.sin(r.angle)*r.speed*s.lead}
}

function chase(m:Match,s:Skill,b:Brain){
  const c=courses[m.options.course],me=m.runners[m.it],map=routes(c,me)
  let best=Infinity,target:Point=me,seat=-1,aim:Point=me
  for(const [i,r] of m.runners.entries()){
    if(i===m.it||i===m.previous)continue
    const ahead=predict(r,s)
    const goal=distance(r,me)>105&&open(ahead,c)&&clearPath(r,ahead,c)?ahead:r
    const {length,waypoint}=map.to(goal)
    const cost=length-r.stuck*2.4
    if(cost<best){target=waypoint;best=cost;seat=i;aim=goal}
  }
  // With only the last tagger nearby, separate first to unlock a return tag.
  if(seat<0){
    b.pursuit=undefined
    return escape(m,me,m.runners[m.previous],s)
  }
  // A fast turn can overshoot the same corner repeatedly. When the route
  // stops getting shorter, risk a trap rather than orbiting the detour.
  const progress=b.pursuit
  if(!progress||progress.seat!==seat||best<progress.cost-20){
    b.pursuit={seat,cost:best,tick:m.tick}
  }else if(m.tick-progress.tick>=hz){
    return routes(c,me,false).to(aim).waypoint
  }
  return target
}

function escape(m:Match,me:PlayerState,it:PlayerState,s:Skill){
  const c=courses[m.options.course],ahead=predict(it,s)
  let best=-Infinity,target:Point=me
  for(const {p,cost} of routes(c,me).visible){
    const d=distance(me,p)
    if(d<45)continue
    const aim=Math.min(1,200/d)
    const near={x:me.x+(p.x-me.x)*aim,y:me.y+(p.y-me.y)*aim}
    const risk=Math.max(0,140-gap(ahead,me,p))
    const cover=clearPath(it,p,c)?0:65
    const turn=((p.x-me.x)*Math.cos(me.angle)+(p.y-me.y)*Math.sin(me.angle))/d
    const score=distance(near,ahead)+0.27*distance(p,it)+cover+turn*24
      -risk*2.5-(cost-d)*1.6-Math.max(0,d-370)*0.35
    if(score>best){target=p;best=score}
  }
  return target
}
export function think(b:Brain,m:Match,seat:number,level:Level):Input{
  const r=m.runners[seat],s=skill[level]
  if(m.tick<0||r.stuck||r.freeze||m.tick>=m.limit)return stand
  if(m.it!==b.it||m.tick>=b.next||distance(b.target,r)<13){
    const hunter=m.it===seat
    if(!hunter||b.it!==m.it)b.pursuit=undefined
    const target=hunter?chase(m,s,b):escape(m,r,m.runners[m.it],s)
    b.stalled=distance(b.last,r)<7&&b.it===m.it?b.stalled+1:0
    b.it=m.it
    b.last={x:r.x,y:r.y}
    b.next=m.tick+s.interval
    b.target={x:target.x,y:target.y}
    if(b.stalled>=3){
      const exits=routes(courses[m.options.course],r).visible.filter(n=>n.cost>60&&n.cost<250)
      exits.sort((a,z)=>distance(a.p,target)-distance(z.p,target))
      if(exits.length){b.target=exits[0].p;b.next=m.tick+13}
      b.stalled=0
    }
    const near=hunter?Math.min(...m.runners.map(o=>o===r?Infinity:distance(o,r))):distance(m.runners[m.it],r)
    const urgent=near<s.alert||m.limit-m.tick<75
    const surplus=r.stamina>actors[r.actor].stamina*(s.reserve+0.42)
    b.dash=!r.tired&&distance(r,b.target)>60&&(urgent||surplus)
  }
  return {x:b.target.x-r.x,y:b.target.y-r.y,dash:b.dash}
}
