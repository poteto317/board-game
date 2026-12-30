import type {Side} from '../../lib/common.ts'
import type {Level} from '../../lib/cpu/level.ts'
import {advance,deal,place,visible,type Match,type Play,type Fault} from '../../lib/speed/match.ts'
import {delay,think} from '../../lib/speed/cpu.ts'

export type Mode=Level|'duo'
export type Local={mode:Mode;match:Match;now:number;due:number}

export function start(mode:Mode):Local{
  return {mode,match:deal(0),now:-3000,due:mode==='duo'?Infinity:delay(mode)}
}

// The caller supplies elapsed foreground time, never wall time since launch.
export function tick(g:Local,dt:number){
  if(g.match.winner!==null||dt<=0||!Number.isFinite(dt))return
  g.now+=dt
  if(g.now<0)return
  const flipped=advance(g.match,g.now)
  if(g.mode==='duo'||g.match.winner!==null)return
  if(flipped)g.due=g.now+delay(g.mode)
  if(g.now<g.due)return
  const p=think(visible(g.match),1,g.mode)
  if(p)place(g.match,1,p,g.now)
  g.due=g.now+delay(g.mode)*(p?1:0.5)
}

export function put(g:Local,seat:Side,p:Play):Fault|null{
  if(g.now<0||seat===1&&g.mode!=='duo')return 'wait'
  return place(g.match,seat,p,g.now)
}
