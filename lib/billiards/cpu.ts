import type {Level} from '../cpu/level.ts'
import {legalFirst,shoot,type Game,type Move} from './game.ts'
import {free,pockets,table,type Point} from './physics.ts'

// How many candidates are tried, at which strengths, and how far the hand shakes.
const skill={
  easy:{tries:6,powers:[45],shake:.07},
  normal:{tries:18,powers:[35,60],shake:.022},
  hard:{tries:48,powers:[28,45,70],shake:.004}
}

function unit(from:Point,to:Point){
  const x=to.x-from.x,y=to.y-from.y,d=Math.sqrt(x*x+y*y)||1
  return {dx:x/d,dy:y/d,d}
}

type Candidate={aim:Point;cue?:Point;ease:number}

/** Ghost ball positions that send each legal ball towards each pocket. */
function candidates(g:Game):Candidate[]{
  const cue=g.balls[0]!,list:Candidate[]=[]
  const targets=g.balls.flatMap((b,i)=>b&&i&&legalFirst(g,i)?[b]:[])
  for(const ball of targets){
    for(const pocket of pockets){
      const out=unit(ball,pocket)
      const aim={x:ball.x-out.dx*table.r*2,y:ball.y-out.dy*table.r*2}
      let from:Point=cue,place:Point|undefined
      if(g.hand){
        const spot={x:aim.x-out.dx*140,y:aim.y-out.dy*140}
        if(free(g.balls,spot,0))from=place=spot
      }
      const line=unit(from,aim),cut=line.dx*out.dx+line.dy*out.dy
      if(cut>.25)list.push({aim,cue:place,ease:cut*cut/(1+(line.d+out.d)/600)})
    }
  }
  list.sort((a,b)=>b.ease-a.ease)
  // With no clear pocket (and on the break) just strike a legal ball.
  for(const ball of targets)list.push({aim:{x:ball.x,y:ball.y},ease:0})
  return list
}

function score(g:Game,move:Move){
  const result=shoot(g,move)
  if(!result)return -Infinity
  const {game,foul,trace}=result
  if(game.over&&g.players===2)return game.winner===g.turn?1000:-1000
  const potted=trace.potted.filter(i=>i&&(g.players===1||legalFirst(g,i))).length
  if(foul)return -200
  return potted*100+(game.turn===g.turn?50:0)
}

/** Yields between trials so the screen stays responsive; returns the chosen shot. */
export function*search(g:Game,level:Level,random:()=>number=Math.random):Generator<undefined,Move>{
  const {tries,powers,shake}=skill[level]
  const list=candidates(g)
  // Keep a few direct hits as a fallback even when many pocket lines exist.
  const chosen=[...list.filter(c=>c.ease>0).slice(0,tries),...list.filter(c=>c.ease===0).slice(0,3)]
  let best:Move={dx:1,dy:0,power:50},value=-Infinity
  for(const {aim,cue,ease} of chosen){
    const from=cue??g.balls[0]!
    const {dx,dy}=unit(from,aim)
    for(const power of g.shots?powers:[90]){
      const move:Move={dx,dy,power,...cue&&{x:cue.x,y:cue.y}}
      const points=score(g,move)+ease*10
      if(points>value){value=points;best=move}
      yield
    }
  }
  // A small rotation without trigonometry, then normalised back to unit length.
  const slip=(random()*2-1)*shake
  const x=best.dx-best.dy*slip,y=best.dy+best.dx*slip,d=Math.sqrt(x*x+y*y)
  return {...best,dx:x/d,dy:y/d}
}
