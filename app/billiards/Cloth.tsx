import {memo} from 'react'
import {pockets,type Point} from '../../lib/billiards/physics'
import type {Direction} from './geometry'

const sights=[125,250,375,625,750,875]

function Materials({id}:{id:string}){
  return <defs>
    <linearGradient id={id+'rail'} x2=".12" y2="1">
      <stop stopColor="#b97749"/><stop offset=".07" stopColor="#743a2a"/>
      <stop offset=".24" stopColor="#4e251e"/><stop offset=".53" stopColor="#8c4630"/>
      <stop offset=".85" stopColor="#50251c"/><stop offset=".97" stopColor="#80462d"/><stop offset="1" stopColor="#2c1718"/>
    </linearGradient>
    <linearGradient id={id+'brass'} x1=".13" y1="0" x2=".78" y2="1">
      <stop stopColor="#7f4926"/><stop offset=".23" stopColor="#e0a95e"/>
      <stop offset=".39" stopColor="#ffdfa1"/><stop offset=".56" stopColor="#a56835"/>
      <stop offset=".8" stopColor="#dca058"/><stop offset="1" stopColor="#6a3920"/>
    </linearGradient>
    <radialGradient id={id+'felt'} r="69%">
      <stop stopColor="#138a79"/><stop offset=".5" stopColor="#067466"/>
      <stop offset=".84" stopColor="#07594e"/><stop offset="1" stopColor="#003832"/>
    </radialGradient>
    <radialGradient id={id+'hole'} cx=".5" cy=".84" r=".8">
      <stop stopColor="#28221f"/><stop offset=".44" stopColor="#090e10"/><stop offset="1" stopColor="#030609"/>
    </radialGradient>
    <radialGradient id={id+'shine'} cx=".34" cy=".26" r=".76">
      <stop stopColor="white" stopOpacity=".44"/><stop offset=".52" stopOpacity="0"/>
      <stop offset=".89" stopColor="#091722" stopOpacity=".42"/><stop offset="1" stopColor="#080e16" stopOpacity=".68"/>
    </radialGradient>
    <pattern id={id+'grain'} width="176" height="17" patternUnits="userSpaceOnUse">
      <path d="M0 2Q34 10 106 4L176 2M0 9Q96 2 146 9H176M0 14Q60 9 82 12T176 14" fill="none" stroke="#ffdfae" opacity=".13"/>
    </pattern>
    <pattern id={id+'weave'} width="5" height="5" patternUnits="userSpaceOnUse">
      <path d="M0 0L5 5M5 0 0 5" stroke="#b8ffe4" strokeWidth=".55" opacity=".11"/>
    </pattern>
  </defs>
}

function Rails({id}:{id:string}){
  return <>
    <rect x="-45" y="-45" width="1090" height="590" rx="42" fill={'url(#'+id+'rail)'} stroke="#211817" strokeWidth="2"/>
    <rect x="-42" y="-42" width="1084" height="584" rx="39" fill={'url(#'+id+'grain)'} stroke={'url(#'+id+'brass)'} strokeWidth="2"/>
    <rect x="-39" y="-39" width="1078" height="578" rx="38" stroke="#261417" fill="none" strokeWidth="2" opacity=".8"/>
    <rect x="-24" y="-24" width="1048" height="548" rx="25" stroke="#ce9554" fill="#172420" strokeWidth="2"/>
    <rect className="bl-felt" width="1000" height="500" fill={'url(#'+id+'felt)'}/>
    <rect width="1000" height="500" fill={'url(#'+id+'weave)'}/>
    <rect x="1" y="1" width="998" height="498" fill="none" stroke="#041e1e" strokeWidth="8" opacity=".3"/>
    {[0,1].map(side=><g key={side} transform={side?'translate(1000 500) rotate(180)':undefined}>
      {sights.map(x=><path key={x} fill="#ffe6b6" d={'M'+x+' -36l4 5-4 5-4-5Z'}/>)}
      {[125,250,375].map(y=><path key={y} fill="#ffe6b6" d={'M-36 '+y+'l5 4 5-4-5-4Z'}/>)}
      <path d="M31-21H472L463 0H46ZM528-21H969L954 0H537ZM-21 31V469L0 454V46Z" fill="#147b66" stroke="#002d28" strokeWidth="2"/>
      <path d="M37-16H465L463-11H43ZM535-16H963L957-11H537ZM-16 37V463L-11 457V43Z"
        fill="#66ce9b" opacity={side?.25:.5}/>
      <path d="M43-5H463M537-5H957M-5 43V457" stroke="#064a3e" strokeWidth="7" opacity=".8"/>
      <path d="M-44 52V-4Q-44-44-4-44H53V-30Q-28-28-30 52ZM947-44H1004Q1044-44 1044-4V52H1030Q1028-28 947-30Z"
        fill={'url(#'+id+'brass)'} stroke="#44251e" strokeWidth="1.5"/>
      <path d="M464-44H536V-24H464Z" fill={'url(#'+id+'brass)'}/>
      {[[-37,39],[39,-37],[961,-37],[1037,39],[470,-34],[530,-34]].map(([x,y])=>
        <circle key={x} cx={x} cy={y} r="2.5" stroke="#fee4b4" fill="#75442d"/>)}
    </g>)}
    {pockets.map(({x,y,reach})=><g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
      <circle r={reach+6} stroke="#150f10" strokeWidth="2" fill="#30221e"/>
      <circle r={reach+3} stroke={'url(#'+id+'brass)'} strokeWidth="2" fill="#101a1a"/>
      <circle r={reach} fill={'url(#'+id+'hole)'}/>
      <path d={'M-'+(reach-3)+' 1a'+(reach-3)+' '+(reach-3)+' 0 0 0 '+(reach*2-6)+' 0'} stroke="#be9160" opacity=".33" strokeWidth="2" fill="none"/>
    </g>)}
  </>
}

export const Cloth=memo(function Cloth({id,portrait}:{id:string;portrait:boolean}){
  return <g aria-hidden="true" pointerEvents="none">
    <Materials id={id}/>
    <Rails id={id}/>
    <g fill="none" stroke="#ddeed4" strokeWidth="1.8" opacity=".23">
      <path d="M220 0V500M220 160a90 90 0 0 0 0 180"/>
      <circle cx="700" cy="250" r="4"/>
    </g>
    <g transform="translate(500 250)" stroke="#afe6c9" opacity=".105" fill="none" strokeWidth="2">
      <path d="M0-76 96 0 0 76-96 0ZM0-66 84 0 0 66-84 0Z"/>
      <circle r="40"/><circle r="35"/>
      <path d="M-45 0H-128M45 0H128M0-40V-76M0 40V76" strokeWidth="4"/>
      <g transform={portrait?'rotate(90)':undefined}><circle cy="-11" r="10" strokeWidth="6"/><circle cy="10" r="12" strokeWidth="6"/></g>
    </g>
  </g>
})

export function Cue({point,aim,charge}:{point:Point;aim:Direction;charge:number}){
  const angle=Math.atan2(aim.dy,aim.dx)*180/Math.PI
  return <g className="bl-cue" aria-hidden="true" pointerEvents="none"
    transform={'translate('+point.x+' '+point.y+') rotate('+angle+') translate('+(-charge*.65)+' 0)'}>
    <path d="M-249-4L-24 0V10L-249 14Z" fill="#000a0d55"/>
    <path d="M-249-8L-25-4V4L-249 8Z" fill="#d8a56d" stroke="#543126" strokeWidth="1.5"/>
    <path d="M-249-8L-162-6-126 0-162 6-249 8Z" fill="#251827"/>
    <path d="M-228-7V7M-219-7V7M-171-6V6" stroke="#ecc585" strokeWidth="4"/>
    <path d="M-215-3H-178L-161 0-178 3H-215Z" fill="#276455"/>
    <path d="M-164-3L-28-2" stroke="#ffefb4" strokeWidth="3"/>
    <path d="M-38 0H-25" stroke="white" strokeWidth="8"/>
    <path d="M-25 0H-21" stroke="#57c5ef" strokeWidth="8"/>
  </g>
}
