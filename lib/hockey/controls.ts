import type {Mode} from './match.ts'
import {dt,H,W,type Field,type Point,type Side,type Targets} from './physics.ts'

export function logical(x:number,y:number,wide:boolean):Point{
  return wide?{x:y*W,y:(1-x)*H}:{x:x*W,y:y*H}
}

type Drag={id:number;kind:string;point:Point}
const arrows=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown']
const letters=['KeyA','KeyD','KeyW','KeyS']

export class Controls{
  private duo:boolean
  private keys=new Set<string>()
  private drags:[Drag|null,Drag|null]=[null,null]
  constructor(mode:Mode|'online'){this.duo=mode==='duo'}

  start(id:number,p:Point,kind:string,button:number){
    const side=p.y>=H/2?0:1
    if(button!==0||side&&!this.duo||this.drags[side]||this.drags.some(d=>d?.id===id))return false
    this.drags[side]={id,kind,point:p}
    return true
  }
  // Return whether this pointer still controls its pad. Mouse events
  // report all remaining buttons, regardless of which one changed.
  private update(id:number,buttons:number,point?:Point){
    for(const side of [0,1] as const){
      const drag=this.drags[side]
      if(drag?.id!==id)continue
      const keep=drag.kind==='mouse'?!!(buttons&1):point!==undefined
      if(!keep)this.drags[side]=null
      else if(point)drag.point=point
      return keep
    }
    return false
  }
  move(id:number,point:Point,buttons:number){
    return this.update(id,buttons,point)
  }
  release(id:number,buttons=0){
    return this.update(id,buttons)
  }
  key(code:string,down:boolean){
    if(!arrows.includes(code)&&!letters.includes(code))return false
    if(!down)return this.keys.delete(code)
    this.keys.add(code)
    return true
  }
  clear(){
    this.keys.clear()
    this.drags=[null,null]
  }

  private aim(side:Side,pad:Point,wide:boolean,steps:number){
    const d=this.drags[side]
    if(d){
      const {x,y}=d.point
      if(d.kind!=='touch')return d.point
      // Taper the finger offset near the goal so the whole baseline is reachable.
      const offset=Math.max(0,Math.min(48,(side?y:H-y)*.6))
      return {x,y:y+(side?offset:-offset)}
    }
    if(!this.keys.size)return null
    const active=(i:number)=>Number((side===0&&this.keys.has(arrows[i]))||
      ((side===1||!this.duo)&&this.keys.has(letters[i])))
    const dx=active(1)-active(0),dy=active(3)-active(2)
    if(!dx&&!dy)return null
    const amount=920*dt*steps/Math.hypot(dx,dy)
    return {x:pad.x+(wide?dy:dx)*amount,y:pad.y+(wide?-dx:dy)*amount}
  }
  targets(f:Field,wide:boolean,steps=1):Targets{
    return [this.aim(0,f.pads[0],wide,steps),this.duo?this.aim(1,f.pads[1],wide,steps):null]
  }
}
