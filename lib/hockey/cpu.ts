import type {Level} from '../cpu/level.ts'
import {clamp,H,padR,puckR,W,type Field,type Point} from './physics.ts'

export const skill={
  easy:{speed:340,delay:.245,error:58,read:.18},
  normal:{speed:580,delay:.135,error:28,read:.74},
  hard:{speed:795,delay:.092,error:23,read:1}
}

// Fold the projected trajectory at the two side rails.
function bank(x:number){
  const span=W-2*puckR
  const along=Math.abs(x-puckR)%(span*2)
  return puckR+Math.min(along,2*span-along)
}

export function aim(f:Field,level:Level,random:()=>number):Point{
  const {puck:p,pads:[blue,red]}=f
  const {error,read}=skill[level]
  const drift=error*(2*random()-1)
  const guard=102
  const intercept=p.vy<0?(p.y-guard)/-p.vy:Infinity
  const incoming=p.vy<-55&&intercept>0
  const projected=bank(p.x+p.vx*(incoming?intercept*read:0))
  let x=W/2+(p.x-W/2)*.24,y=guard
  if(level==='hard'&&p.vy< -270&&p.y>130&&Math.abs(projected-W/2)<155){
    // On a fast cross, line up the face of the mallet at contact.
    // Chasing the current position leaves the near post open.
    const contact=Math.max(0,(p.y-guard-padR-puckR)/-p.vy)
    const lane=bank(p.x+p.vx*contact)
    const strike=clamp(p.vx/Math.max(120,-p.vy)*19,-20,20)
    x=clamp(lane+strike,W/2-130,W/2+130)
  }else if(p.y>H/2-12||incoming&&intercept>.25&&p.y>300){
    if(incoming)x=W/2+clamp(projected-W/2,-130,130)
  }else if(p.y<red.y-18){
    // Go around a loose puck instead of sweeping it into our own goal.
    x=p.x+(red.x>p.x?88:-88)
    y=padR
  }else{
    const lead=Math.min(.13,Math.abs(red.y-p.y)/skill[level].speed)
    const corner=blue.x>=W/2?-72:72
    const target=W/2+corner*read
    x=bank(p.x+p.vx*lead*read)+clamp((p.x-target)*.095,-24,24)
    y=p.y+36
  }
  return {x:clamp(x+drift,padR,W-padR),y:clamp(y,padR,H/2-padR)}
}
