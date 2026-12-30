import {memo} from 'react'
import {pockets,type Point} from '../../lib/billiards/physics'
import type {Direction} from './geometry'

const sights=[125,250,375,625,750,875]

export const Cloth=memo(function Cloth({id}:{id:string}){
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <linearGradient id={id+'rail'} x2="0" y2="1">
        <stop stopColor="#ca9059"/><stop offset=".06" stopColor="#78412b"/>
        <stop offset=".5" stopColor="#43251f"/><stop offset=".95" stopColor="#834732"/>
        <stop offset="1" stopColor="#351e19"/>
      </linearGradient>
      <radialGradient id={id+'felt'} r="70%">
        <stop stopColor="#219e78"/><stop offset=".7" stopColor="#12735b"/><stop offset="1" stopColor="#094738"/>
      </radialGradient>
      <radialGradient id={id+'shine'} cx=".34" cy=".26" r=".76">
        <stop stopColor="white" stopOpacity=".35"/><stop offset=".48" stopOpacity="0"/><stop offset="1" stopOpacity=".45"/>
      </radialGradient>
      <pattern id={id+'grain'} width="17" height="13" patternUnits="userSpaceOnUse">
        <path d="M0 2H17M0 8H17M6 12H12" stroke="#ffe7b3" strokeOpacity=".08"/>
      </pattern>
    </defs>
    <rect x="-45" y="-45" width="1090" height="590" rx="38" fill={'url(#'+id+'rail)'} stroke="#321d17" strokeWidth="2"/>
    <rect x="-40" y="-40" width="1080" height="580" rx="34" fill={'url(#'+id+'grain)'} stroke="#ffcb88" strokeOpacity=".55" strokeWidth="2"/>
    <rect x="-20" y="-20" width="1040" height="540" rx="20" fill="#0c4e40" stroke="#271b13" strokeWidth="4"/>
    <path d="M0 0H1000L1016-16H-16ZM0 500H1000L1016 516H-16Z" fill="#20926f"/>
    <rect className="bl-felt" width="1000" height="500" fill={'url(#'+id+'felt)'} stroke="#062e25" strokeWidth="3"/>
    <path d="M220 0V500M220 160a90 90 0 0 0 0 180" fill="none" stroke="#fff" strokeOpacity=".21" strokeWidth="2"/>
    {sights.map(x=><path key={x} fill="#ffe7b7" d={'M'+x+' -35l4 5-4 5-4-5ZM'+x+' 525l4 5-4 5-4-5Z'}/>)}
    {[125,250,375].map(y=><path key={y} fill="#ffe7b7" d={'M-35 '+y+'l5 4 5-4-5-4ZM1025 '+y+'l5 4 5-4-5-4Z'}/>)}
    {pockets.map(({x,y,reach})=><g key={x+'-'+y} transform={'translate('+x+' '+y+')'}>
      <circle r={reach+3} stroke="#d7ae72" strokeWidth="3" fill="#312823"/>
      <circle r={reach} fill="#030907"/>
      <path d={'M-'+(reach-4)+' 1a'+(reach-4)+' '+(reach-4)+' 0 0 0 '+(reach*2-8)+' 0'} stroke="#ffffff24" strokeWidth="3" fill="none"/>
    </g>)}
  </g>
})

export function Cue({point,aim}:{point:Point;aim:Direction}){
  const angle=Math.atan2(aim.dy,aim.dx)*180/Math.PI
  return <g className="bl-cue" aria-hidden="true" pointerEvents="none"
    transform={'translate('+point.x+' '+point.y+') rotate('+angle+')'}>
    <path d="M-209-7L-25-4V4L-209 7Z" fill="#efc48b" stroke="#573522" strokeWidth="1.5"/>
    <path d="M-209-7L-154-6V6L-209 7Z" fill="#2e2423"/>
    <path d="M-185-6V6M-177-6V6" stroke="#ecc585" strokeWidth="3"/>
    <path d="M-153-3L-28-2" stroke="#ffedc1" strokeWidth="2"/>
    <path d="M-34 0H-24" stroke="white" strokeWidth="8"/>
    <path d="M-25 0H-21" stroke="#57c5ef" strokeWidth="8"/>
  </g>
}
