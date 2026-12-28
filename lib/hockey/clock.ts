import {dt} from './physics.ts'

export class Clock{
  private last?:number
  private fraction=0
  pause(){this.last=undefined}
  advance(now:number,tick:()=>void){
    const elapsed=now-(this.last??now)
    this.last=now
    // Keep sub-tick time, but never simulate a missed background interval.
    this.fraction+=Math.max(0,Math.min(100,elapsed))/(1000*dt)
    const steps=Math.floor(this.fraction+1e-8)
    this.fraction-=steps
    for(let i=0;i<steps;i++)tick()
  }
}
