import type {Level} from '../cpu/level.ts'
import type {Game} from './game.ts'
import {clamp,limits,roll,spots,type Shot} from './physics.ts'

// How many candidates are tried and how far the chosen aim may be off.
const skill={easy:{tries:6,error:4.5},normal:{tries:30,error:1.8},hard:{tries:120,error:.3}}

/** Lines through the pocket and through each pin that is still up. */
function candidates(g:Game,random:()=>number):Shot[]{
  const full=g.pins.every(Boolean)
  const up=spots.filter((_,i)=>g.pins[i])
  const aims=full?[2.5,-2.5,3,-3,2,-2]:
    [up.reduce((sum,p)=>sum+p.x,0)/up.length,...up.flatMap(p=>[p.x,p.x+2,p.x-2])]
  const list:Shot[]=[]
  for(const power of [60,45,75])for(const curve of [0,-35,35])for(const x of [0,6,-6,12,-12])for(const aim of aims){
    list.push({x,aim:clamp(aim,limits.aim),curve,power})
  }
  // A shuffled order lets a weak player see only a few of them.
  for(let i=list.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[list[i],list[j]]=[list[j],list[i]]
  }
  return list
}

/** Yields between trials so the screen stays responsive; returns the chosen throw. */
export function*search(g:Game,level:Level,random:()=>number=Math.random):Generator<undefined,Shot>{
  const {tries,error}=skill[level]
  let best:Shot={x:0,aim:0,curve:0,power:60},value=-1
  for(const shot of candidates(g,random).slice(0,tries)){
    const down=roll(g.pins,shot).down.length
    if(down>value){value=down;best=shot}
    yield
    if(value===g.pins.filter(Boolean).length)break
  }
  const aim=clamp(best.aim+(random()*2-1)*error,limits.aim)
  return {...best,aim}
}
