import type {Level} from '../cpu/level.ts'
import {aim,skill} from './cpu.ts'
import {dt,field,integrate,playerSpeed,puckR,type Field,type Hit,type Point,type Side,type Targets} from './physics.ts'

export type Mode=Level|'duo'|'lesson'
export const winning=5
export type Match={
  field:Field
  score:[number,number]
  mode:Mode
  phase:'ready'|'play'|'goal'|'over'
  lesson:0|1|2
  scorer?:Side
  wait:number
  stalled:number
  anchorY:number
  rally:number
  think:number
  target:Point|null
  random:()=>number
}

function place(m:Match,wait:number){
  m.field=field()
  m.wait=wait
  m.phase=wait?'ready':'play'
  m.stalled=m.rally=m.think=0
  m.anchorY=m.field.puck.y
  m.target=null
  if(m.mode==='lesson'){
    m.field.solo=true
    m.field.puck.y=m.lesson===0?450:619
  }
}

export function createMatch(mode:Mode,random=Math.random):Match{
  const m:Match={mode,random,phase:'ready',field:field(),score:[0,0],lesson:0,
    wait:0,stalled:0,anchorY:0,rally:0,think:0,target:null}
  place(m,mode==='lesson'?0:2.4)
  return m
}

function serve(m:Match){
  m.phase='play'
  if(m.mode==='lesson')return
  const toRed=m.scorer===undefined?m.random()<.5:m.scorer===0
  const vx=(m.random()<.5?-1:1)*(87+m.random()*185)
  Object.assign(m.field.puck,{vx,vy:toRed?-455:455})
  m.scorer=undefined
}

function teach(m:Match,targets:Targets,hit?:Hit){
  const {pads:[blue],puck}=m.field
  const oldX=blue.x,oldY=blue.y
  let struck=false
  const who=integrate(m.field,targets,[playerSpeed,0],(x,y,v,k)=>{
    if(k==='pad')struck=true
    hit?.(x,y,v,k)
  })
  if(m.lesson===0){
    m.rally+=Math.hypot(blue.x-oldX,blue.y-oldY)
    if(m.rally<88)return
    m.lesson=1
  }else if(m.lesson===1){
    if(!struck)return
    m.lesson=2
  }else{
    if(who===0){m.phase='over';return}
    // Only reset after a shot. Beginners may take their time before it.
    if(struck)m.rally=dt
    if(!m.rally&&who===undefined)return
    m.rally+=dt
    if(who===undefined&&m.rally<5&&Math.hypot(puck.vx,puck.vy)>30)return
  }
  place(m,.58)
}

export function step(m:Match,targets:Targets,hit?:Hit){
  if(m.phase==='over')return
  if(m.phase!=='play'){
    m.wait-=dt
    if(m.wait<=0){
      if(m.phase==='goal')place(m,.95)
      else serve(m)
    }
    return
  }
  if(m.mode==='lesson')return teach(m,targets,hit)
  const level=m.mode==='duo'?null:m.mode
  if(level){
    m.think-=dt
    if(m.think<=0){
      m.target=aim(m.field,level,m.random)
      m.think=skill[level].delay
    }
  }
  const who=integrate(m.field,level?[targets[0],m.target]:targets,
    [playerSpeed,level?skill[level].speed:playerSpeed],(x,y,v,k)=>{
      if(k==='pad')m.rally=0
      hit?.(x,y,v,k)
    })
  if(who!==undefined){
    m.scorer=who
    m.score[who]++
    m.phase=m.score[who]===winning?'over':'goal'
    m.wait=1.15
    return
  }
  const p=m.field.puck
  m.rally+=dt
  // A puck squeezed between pads can jitter with a high rebound speed.
  // Count progress only when it travels away from the last rally position.
  m.stalled+=dt
  if(Math.abs(p.y-m.anchorY)>=puckR&&Math.abs(p.vy)>=30&&Math.hypot(p.vx,p.vy)>=85){
    m.anchorY=p.y
    m.stalled=0
  }
  if(m.stalled>2.5||m.rally>20)place(m,1.25)
}
