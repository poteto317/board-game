import {createMatch,step,type Match} from './match.ts'
import {H,W,type Body,type Hit,type Side,type Targets} from './physics.ts'

// Each device sends targets in its own coordinate system, blue at the bottom.
// Only the simulation uses the host's axes and the actual seat numbers.
export type Sample=[number,number]|null
export type Rink=Omit<Match,'random'>&{seed:number}
export const fps=30,ticks=8,windowSize=60

function state(m:Match,seed:number):Rink{
  // Functions cannot travel through D1 or JSON. Keep only the generator's seed.
  const snapshot={...m,seed,random:undefined}
  return snapshot
}

export function newRink(seed:number):Rink{
  return state(createMatch('duo'),seed)
}

export function advance(r:Rink,a:Sample,b:Sample,hit?:Hit){
  // The seed is part of each checkpoint. Replaying unconfirmed frames must
  // generate the same serve even across a JSON round trip.
  let seed=r.seed
  const match:Match={...r,random:()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }}
  const targets:Targets=[a&&{x:a[0],y:a[1]},b&&{x:W-b[0],y:H-b[1]}]
  for(let i=0;i<ticks;i++)step(match,targets,hit)
  Object.assign(r,state(match,seed))
}

function turn(p:Body):Body{
  return {x:W-p.x,y:H-p.y,vx:-p.vx,vy:-p.vy}
}

// Return a separate view so interpolation and visual effects cannot mutate
// the checkpoint or change a score on the server's side.
export function perspective(r:Rink,seat:Side):Match{
  const {field:{puck,pads:[a,b]},score,scorer}=r
  return {...r,random:Math.random,
    field:{solo:false,puck:seat?turn(puck):{...puck},pads:seat?[turn(b),turn(a)]:[{...a},{...b}]},
    score:[score[seat],score[1-seat]],
    scorer:scorer===undefined?undefined:scorer===seat?0:1,
    anchorY:seat?H-r.anchorY:r.anchorY}
}
