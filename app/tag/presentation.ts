import {hz} from '../../lib/tag/catalog.ts'
import {advancePlayer,type Match} from '../../lib/tag/match.ts'
import {stand,type Input} from '../../lib/tag/motion.ts'
import type {LiveTag} from '../roomClient.ts'
import type {Engine} from './local.ts'

// The display may extrapolate a short distance, but cannot transfer the
// tag or finish a match. Reconcile to each authoritative checkpoint.
export function presentation(initial:LiveTag,at:number){
  let source=initial,received=at,delay=0,input=stand
  const engine:Engine={
    seat:initial.seat,initial:initial.match!,level:'online',names:initial.roster.map(p=>p.name),
    frame(control,_elapsed,now){
      input=control
      const m=source.match!
      if(source.finished)return m
      const steps=Math.min(7,m.limit-1-m.tick,Math.floor(Math.max(0,now-received+delay)*hz/1000))
      if(steps<=0)return m
      const shown:Match={...m,runners:m.runners.map(r=>({...r}))}
      const intents:Input[]=shown.runners.map((r,i)=>i===engine.seat?control:
        r.speed>0?{x:Math.cos(r.angle),y:Math.sin(r.angle),dash:r.dash}:stand)
      for(let n=0;n<steps;n++){
        if(shown.tick>=0){
          for(let i=0;i<shown.runners.length;i++)advancePlayer(shown,i,intents[i])
          if(shown.lock)shown.lock--
        }
        shown.tick++
      }
      return shown
    },
    release(){input=stand},
    finish:()=>source.finished
  }
  return Object.assign(engine,{
    input:()=>input,
    receive(snapshot:LiveTag,now:number,rtt=0){
      source=snapshot
      received=now
      delay=Math.min(90,Math.max(0,rtt/2))
    }
  })
}
