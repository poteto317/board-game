import {memo} from 'react'
import {lane} from '../../lib/bowling/physics'
import {laneWidth,view} from './projection'

const width=laneWidth(lane.half)
const gutter=(view.w-width)/2

export const Deck=memo(function Deck({id}:{id:string}){
  const board=width/17
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <linearGradient id={id+'wood'} x2="0" y2="1">
        <stop stopColor="#643625"/><stop offset=".23" stopColor="#edaf64"/>
        <stop offset=".5" stopColor="#ffd798"/><stop offset=".85" stopColor="#dda05e"/>
        <stop offset="1" stopColor="#f8c382"/>
      </linearGradient>
      <linearGradient id={id+'gutter'}>
        <stop stopColor="#71578d"/><stop offset=".15" stopColor="#231b33"/>
        <stop offset=".52" stopColor="#0e1123"/><stop offset=".95" stopColor="#564264"/>
      </linearGradient>
      <radialGradient id={id+'pin'} cx=".35" cy=".36" r=".7">
        <stop stopColor="#fff"/><stop offset=".63" stopColor="#fffaf0"/><stop offset="1" stopColor="#b4b4c9"/>
      </radialGradient>
      <radialGradient id={id+'ball'} cx=".32" cy=".25" r=".75">
        <stop stopColor="#96b5ff"/><stop offset=".37" stopColor="#4568ef"/>
        <stop offset=".83" stopColor="#2935a1"/><stop offset="1" stopColor="#181853"/>
      </radialGradient>
      <pattern id={id+'boards'} width={board*4} height="69" patternUnits="userSpaceOnUse" x={gutter}>
        {[0,1,2,3].map(i=><g key={i} transform={'translate('+i*board+' 0)'}>
          <rect width={board} height="69" fill={i%2?'#fffcdf':'#8f4112'} opacity={i===1?.13:.06}/>
          <path d={'M0 0V69M0 '+(10+i*16)+'h'+board} stroke="#7f411a" strokeWidth=".25" opacity=".4"/>
          <path d="M1 1Q3 18 1 49M3 33Q2 46 3 68" fill="none" stroke="#8e4e1f" strokeWidth=".23" opacity=".17"/>
        </g>)}
      </pattern>
    </defs>
    <rect width="100" height="200" rx="3" fill={'url(#'+id+'gutter)'}/>
    {[0,100-gutter].map(x=><rect key={x} x={x} width={gutter} height="200" rx="1" fill={'url(#'+id+'gutter)'}/>)}
    <rect x={gutter} width={width} height="200" fill={'url(#'+id+'wood)'}/>
    <rect x={gutter} width={width} height="200" fill={'url(#'+id+'boards)'}/>
    <path d="M1 4V198M99 4V198" stroke="#a38aff" strokeWidth="1.2"/>
    <path d="M3 4V198M97 4V198" stroke="#b9e3ff" strokeWidth=".4"/>
    <rect x="3" y="1" width="94" height="17" rx="2" fill="#241f3a" stroke="#9777d0" strokeWidth=".6"/>
    <path d="M7 14H93" stroke="#ffba8a" strokeWidth="1.2"/>
    <path d="M10 7H34M66 7H90" stroke="#b393ff" strokeWidth=".7"/>
    {[41,50,59].map(x=><path key={x} transform={'translate('+x+' 7)'} d="M-3-1.5L0 1 3-1.5" fill="none" stroke="#ffd39b" strokeWidth="1.5"/>)}
    <path d="M10 168H90" stroke="#6d3727" strokeWidth="1"/>
    {[20,30,40,50,60,70,80].map(x=><circle key={x} cx={x} cy="158" r={x===50?1.2:.75} fill="#6b3c27"/>)}
  </g>
})

export function LanePin({id,down}:{id:string;down:boolean}){
  return <g className={down?'bw-pin down':'bw-pin'} transform={down?'rotate(65)':undefined}>
    <ellipse cy="3" rx="4.8" ry="2.3" fill="#57271066"/>
    <path d="M-2 4Q-5 1-3-3Q-1-6-2-8C-4-13 4-13 2-8Q1-6 3-3Q5 1 2 4Z"
      fill={'url(#'+id+'pin)'} stroke="#634452" strokeWidth=".4"/>
    <path d="M-1.8-7H1.8M-2.2-5.4H2.2" fill="none" stroke="#dc2744" strokeWidth="1.1"/>
  </g>
}
