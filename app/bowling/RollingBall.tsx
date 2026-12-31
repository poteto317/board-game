import {lane} from '../../lib/bowling/physics'
import {laneWidth,toScreen} from './projection'

// Rotate the seams around the horizontal rolling axis. Highlights stay under
// the lights, while the thumb and finger holes turn out of sight on the back.
export function RollingBall({id,y,charge,active}:{id:string;y:number;charge:number;active:boolean}){
  const depth=toScreen(0,y).y
  const scale=laneWidth(1,depth)/laneWidth(1)
  const angle=y/lane.ball*.22
  return <g transform={'scale('+scale+')'} aria-hidden="true">
    <ellipse cy="7.6" rx="12" ry="6" fill="#28101c6b"/>
    <ellipse cy="10" rx="7" ry="2" fill="#301e4899"/>
    {active&&<>
      <circle r="14.6" stroke="#f8fff5" opacity=".88" fill="none" strokeWidth=".7"/>
      {!!charge&&<circle r="14.6" fill="none" stroke="#43269c" strokeWidth="2.2" pathLength="100"
        strokeDasharray={charge+' 100'} transform="rotate(-90)"/>}
    </>}
    <circle r="11.6" fill={'url(#'+id+'ball)'} stroke="#151432" strokeWidth=".65"/>
    <g clipPath={'url(#'+id+'orb)'}>
      {[0,1,2].map(i=>{
        const phase=angle+i*2*Math.PI/3
        return <g key={i} transform={'translate(0 '+(-11*Math.sin(phase))+') scale(1 '+Math.cos(phase)+')'} opacity={Math.max(0,Math.cos(phase))}>
          <path d="M-15-8C-5-4-9 4 1 3S10 0 14 8C5 1-5 13-11 0Z" fill="#b043ff" opacity=".77"/>
          <path d="M-15-6C-4-2-8 5 1 4S9 1 13 8" fill="none" stroke="#ff9de6" strokeWidth=".5"/>
          <path d="M-15 3Q-5 14 14 6" stroke="#64e0fc" opacity=".76" strokeWidth="1.3" fill="none"/>
        </g>
      })}
      {[[0,-.26,1.65],[4,-.34,1.55],[2,.18,1.85]].map(([x,offset,r])=>{
        const phase=angle-offset
        return Math.cos(phase)>0&&<ellipse key={x} cx={x} cy={-11*Math.sin(phase)} rx={r} ry={r*Math.cos(phase)}
          fill="#07062a" stroke="#a0caff" strokeOpacity=".5" strokeWidth=".32"/>
      })}
      <circle r="11.6" fill={'url(#'+id+'glaze)'}/>
    </g>
    <path d="M-9-3Q-7-8-2-9" fill="none" stroke="#ffffffd9" strokeWidth="1.4" strokeLinecap="round"/>
    <path d="M7-7Q9-5 9-2" fill="none" stroke="#ffbaf6c9" strokeWidth=".75" strokeLinecap="round"/>
  </g>
}
