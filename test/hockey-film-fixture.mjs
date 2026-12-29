import {newTape,capture} from '../lib/hockey/tape.ts'
import {field,H,puckR} from '../lib/hockey/physics.ts'

// A shot travels from the center to a post. Positions are in host coordinates.
export function recording({points=[0,1,0,1,1,0,0,0],extra=0,resume=false,position=()=>{},step=1}={}){
  let tape=newTape()
  let tick=0
  const send=(phase,f,scorer)=>capture(tape,tick,{phase,field:f,scorer})
  const goals=[],resets=[]
  send('ready',field())
  tick+=72
  for(let i=0;i<extra;i++){
    const f=field()
    for(let j=0;j<480;j++){
      f.puck.x=260+165*Math.sin(j/20)
      send('play',f)
      tick++
    }
    resets.push(tick)
    send('ready',field())
    tick+=38
  }
  for(const [i,scorer] of points.entries()){
    const final=i===points.length-1
    const f=field()
    for(let j=0;j<=32;j++){
      f.puck.x=260+j*2
      f.puck.y=450+(scorer?1:-1)*(H/2+puckR)*j/32
      f.pads[0].x=260-j*3
      f.pads[1].x=260-j
      position(f,j,i)
      if(resume&&j===25)tape=JSON.parse(JSON.stringify(tape))
      if(j===32||j%step===0)send(j<32?'play':final?'over':'goal',f,scorer)
      if(j<32)tick++
    }
    goals.push(tick)
    if(!final){
      tick+=35
      send('goal',f,scorer)
      tick++
      resets.push(tick)
      send('ready',field())
      tick+=29
    }
  }
  return {tape,data:tape.data,goals,resets,tick}
}

// Drift left after starting just beside the interception point (308, 857).
export function leaveGuard({pads:[p]},j,gap){
  p.x=308-gap-Math.max(0,j-14)*10
  p.y=857
}
