import {unpack,type Pose} from './tape.ts'
import {clamp,type Body,type Side} from './physics.ts'

export type Film={frames:Pose[];goals:number[];duration:number;coarse:boolean}
export function timeline(data:string,side:Side):Film|null{
  const frames=unpack(data,side)
  if(!frames)return null
  const goals:number[]=[]
  let coarse=false
  for(let i=1;i<frames.length;i++){
    if(frames[i].scorer!==undefined)goals.push(i)
    if(frames[i-1].phase==='play'&&frames[i].tick>frames[i-1].tick+1)coarse=true
  }
  return {frames,goals,duration:frames[frames.length-1].tick,coarse}
}

export function sampleAt({frames,duration}:Film,tick:number):Pose{
  tick=clamp(tick,0,duration)
  let lo=0,hi=frames.length
  while(hi-lo>1){
    const mid=(lo+hi)>>>1
    if(frames[mid].tick<=tick)lo=mid
    else hi=mid
  }
  const a=frames[lo],b=frames[hi]
  if(tick===a.tick)return a
  // A hold is not movement. In particular, never slide a goal back to
  // center or join two rallies across a scoreless reset.
  if(a.phase!=='play'||!b||b.phase==='ready')return {...a,tick}
  const t=(tick-a.tick)/(b.tick-a.tick)
  const mix=(u:Body,v:Body)=>({x:u.x+t*(v.x-u.x),y:u.y+t*(v.y-u.y),vx:0,vy:0})
  const x=a.field,y=b.field
  return {...a,tick,field:{solo:false,puck:mix(x.puck,y.puck),pads:[mix(x.pads[0],y.pads[0]),mix(x.pads[1],y.pads[1])]}}
}
