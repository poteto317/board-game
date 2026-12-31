import {pockets,type Balls,type Point} from '../../lib/billiards/physics'
import {colorOf} from './Art'

function Ripple({at,age}:{at:Point;age:number}){
  const pocket=pockets.find(p=>Math.hypot(p.x-at.x,p.y-at.y)<p.reach+36)
  if(!pocket)return null
  return <g transform={'translate('+pocket.x+' '+pocket.y+')'} fill="none" stroke="#ffdf86" opacity={1-age/12}>
    <circle r={pocket.reach+4+age*1.7} strokeWidth="4"/>
    {[0,45,90,135,180,225,270,315].map(deg=><path key={deg} transform={'rotate('+deg+')'}
      d={'M'+(pocket.reach+8+age*2)+' 0h9'} strokeWidth="3" strokeLinecap="round"/>)}
  </g>
}

/** Trace fast balls for three frames. A sunk ball briefly lights its pocket. */
export function ShotTrail({recent,balls}:{recent:Balls[];balls:Balls}){
  const earlier=recent[Math.max(0,recent.length-4)]
  return <g aria-hidden="true" pointerEvents="none">
    {balls.map((b,id)=>{
      if(!b){
        const i=recent.findIndex(frame=>!frame[id])
        return i>0&&<Ripple key={id} at={recent[i-1][id]!} age={recent.length-1-i}/>
      }
      const from=earlier[id]
      if(!from)return null
      const dx=b.x-from.x,dy=b.y-from.y,length=Math.hypot(dx,dy)
      if(length<20)return null
      const angle=Math.atan2(dy,dx)*180/Math.PI
      return <g key={id} transform={'translate('+b.x+' '+b.y+') rotate('+angle+')'} opacity={Math.min(.42,length/200)}>
        <path d={'M0-13L-'+length+' 0 0 13Z'} fill={colorOf(id)}/>
        <path d={'M0-7L-'+length+' 0'} fill="none" stroke="#fff" strokeWidth="3"/>
      </g>
    })}
  </g>
}
