import {memo} from 'react'
import {laneWidth,view} from './projection'

const mid=view.w/2
const point=(x:number,y:number)=>(mid+laneWidth(x,y)/2)+' '+y
const strip=(a:number,b:number,top=24,bottom=200)=>
  'M'+point(a,top)+'L'+point(b,top)+' '+point(b,bottom)+' '+point(a,bottom)+'Z'

export function Lighting({id}:{id:string}){
  return <defs>
    <linearGradient id={id+'wood'} x2="0" y2="1">
      <stop stopColor="#66334b"/><stop offset=".13" stopColor="#da8f58"/>
      <stop offset=".37" stopColor="#f4bb78"/><stop offset=".5" stopColor="#ffd690"/>
      <stop offset=".82" stopColor="#d98a4c"/><stop offset="1" stopColor="#8d4644"/>
    </linearGradient>
    <linearGradient id={id+'side'} x2="0" y2="1">
      <stop stopColor="#321841"/><stop offset=".22" stopColor="#542e54"/>
      <stop offset=".65" stopColor="#432749"/><stop offset="1" stopColor="#191831"/>
    </linearGradient>
    <linearGradient id={id+'bounce'} x2="0" y2="1">
      <stop stopColor="#fff7e4" stopOpacity=".75"/><stop offset="1" stopColor="#fff4ea" stopOpacity="0"/>
    </linearGradient>
    <linearGradient id={id+'neon'}>
      <stop stopColor="#74f4ff"/><stop offset=".5" stopColor="#c19dff"/><stop offset="1" stopColor="#ff75b2"/>
    </linearGradient>
    <linearGradient id={id+'pin'}>
      <stop stopColor="#968bad"/><stop offset=".17" stopColor="#f0f1ff"/>
      <stop offset=".38" stopColor="#fff"/><stop offset=".63" stopColor="#fff9eb"/>
      <stop offset=".95" stopColor="#b7a2bf"/><stop offset="1" stopColor="#9578a1"/>
    </linearGradient>
    <radialGradient id={id+'ball'} cx=".32" cy=".25" r=".76">
      <stop stopColor="#88efff"/><stop offset=".32" stopColor="#376ffc"/>
      <stop offset=".64" stopColor="#3037cf"/><stop offset=".91" stopColor="#39157f"/><stop offset="1" stopColor="#17134c"/>
    </radialGradient>
    <radialGradient id={id+'glaze'} cx=".44" cy=".34" r=".7">
      <stop stopColor="white" stopOpacity=".16"/><stop offset=".4" stopColor="#00042b" stopOpacity="0"/>
      <stop offset=".88" stopColor="#060332" stopOpacity=".76"/><stop offset="1" stopColor="#2dbdff" stopOpacity=".45"/>
    </radialGradient>
    <clipPath id={id+'orb'}><circle r="11.6"/></clipPath>
    <radialGradient id={id+'light'}>
      <stop stopColor="#f4faff" stopOpacity=".85"/><stop offset="1" stopColor="#cfbbff" stopOpacity="0"/>
    </radialGradient>
    <pattern id={id+'mesh'} width="2.2" height="2.2" patternUnits="userSpaceOnUse">
      <circle cx="1" cy="1" r=".45" fill="#a897ff" opacity=".29"/>
    </pattern>
  </defs>
}

function Boards({id}:{id:string}){
  return <>
    <path d={strip(-21,21)} fill={'url(#'+id+'wood)'}/>
    {Array.from({length:23},(_,i)=>{
      const a=(i/23-.5)*42,b=((i+1)/23-.5)*42
      const y=32+(i*47)%65
      return <g key={i}>
        <path d={strip(a,b)} fill={['#752b2330','#ffcf9830','#fffae329','#a02b1214','#ffefc226'][i%5]}/>
        <path d={'M'+point(a,24)+'L'+point(a,200)+'M'+point(a,y)+'L'+point(b,y)+'M'+point(a,y+78)+'L'+point(b,y+78)}
          fill="none" stroke="#632c28" strokeWidth=".25" opacity=".45"/>
        <path d={'M'+point(a+.5,y)+'Q'+point(a+1.3,y+47)+' '+point(a+.6,y+71)+'M'+point(b-.45,y+75)+'L'+point(b-.6,199)}
          fill="none" stroke="#7e2d1d" strokeWidth=".2" opacity=".2"/>
      </g>
    })}
    <path d={strip(-20,20,24,82)} fill={'url(#'+id+'bounce)'} opacity=".34"/>
    <path d={strip(-8,8,31,140)} fill={'url(#'+id+'bounce)'} opacity=".18"/>
    <path d={strip(-21,21,160,161.6)} fill="#3f1c3c" opacity=".86"/>
    <path d={strip(-21,21,161.6,162)} fill="#ffe4b0"/>
    {[-15,-10,-5,0,5,10,15].map(x=><circle key={x} cx={mid+laneWidth(x,149)/2} cy="149" r={x?.72:1} fill="#49233b"/>)}
  </>
}

function Sides({id,flip}:{id:string;flip:boolean}){
  const light=flip?'#ff73c2':'#66f3ff'
  return <g transform={flip?'translate(136) scale(-1 1)':undefined}>
    <path d={strip(-95,-24)} fill={'url(#'+id+'side)'}/>
    {Array.from({length:17},(_,i)=><path key={i} d={strip(-34-i*3,-33.8-i*3)} fill="#170d32" opacity=".5"/>)}
    <path d={strip(-31,-27)} fill="#131028"/>
    <path d={strip(-32,-31.3)} fill="#a187ff"/>
    <path d={strip(-30.6,-29)} fill="#473376"/>
    <path d={strip(-29.5,-28)} fill={light} opacity=".36"/>
    <path d={strip(-29,-28.6)} fill="#fff9fe"/>
    <path d={strip(-28,-21)} fill="#17122b"/>
    <path d={strip(-27,-26.3)} fill="#524979"/>
    <path d={strip(-24.8,-22.7)} fill="#332b50"/>
    <path d={strip(-23.5,-22.9)} fill="#635b90"/>
    <path d={strip(-22,-21)} fill="#130e28"/>
    <path d={strip(-21,-20.6)} fill="#fff6e0" opacity=".78"/>
    <path d={strip(-20.5,-17,26,148)} fill={'url(#'+id+'bounce)'} opacity=".42"/>
    <path d={strip(-48,-46,24,150)} fill={light} opacity=".15"/>
    <path d={strip(-66,-57,24,170)} fill={'url(#'+id+'bounce)'} opacity=".09"/>
    <path d={strip(-70,-69)} fill="#14152d"/>
    <path d={strip(-70,-69.7)} fill={light}/>
  </g>
}

export const Deck=memo(function Deck({id}:{id:string}){
  return <g aria-hidden="true" pointerEvents="none">
    <Lighting id={id}/>
    <rect x="-150" width="436" height="200" fill="#15112c"/>
    <Boards id={id}/>
    <Sides id={id} flip={false}/><Sides id={id} flip/>
    <rect x="-150" width="436" height="24" fill={'url(#'+id+'mesh)'}/>
    <path d="M-150 24H286" stroke={'url(#'+id+'neon)'} strokeWidth="1.1"/>
    {[false,true].map(flip=><g key={String(flip)} transform={flip?'translate(136) scale(-1 1)':undefined}>
      <path d="M-80 5H6L14 13 7 20H-80M-80 9H2L6 13 3 16H-80" fill="none" stroke={flip?'#ff68bc':'#5be9ff'} strokeWidth=".9"/>
      <path d="M12 0 24 12 12 24M19 0 31 12 19 24" fill="none" stroke="#9874ff" strokeWidth="2"/>
      <ellipse cx="13" cy="13" rx="19" ry="14" fill={'url(#'+id+'light)'} opacity=".45"/>
      <ellipse cx="29" cy="24" rx="19" ry="8" fill={'url(#'+id+'light)'}/>
    </g>)}
    <rect x="30" y="2" width="76" height="20" rx="4" fill="#19102d" stroke={'url(#'+id+'neon)'} strokeWidth=".8"/>
    <path d="M36 9H46M37 12H44M38 15H42M90 9H100M92 12H99M94 15H98" fill="none" stroke={'url(#'+id+'neon)'} strokeWidth="1.45"/>
    <path d="M38 25H98" stroke="#ffde93" strokeWidth=".65"/>
  </g>
})

export function LanePin({id,down,left}:{id:string;down:boolean;left:boolean}){
  return <g transform={left?'scale(-1 1)':undefined}><g className={down?'bw-pin down':'bw-pin'} transform={down?'rotate(72)':undefined}>
    <ellipse cy="3.7" rx="5.1" ry="1.8" fill="#32143380"/>
    <path d="M-2.3 4Q-5 1-3.3-3Q-1.4-7-2.3-9C-4-14.2 4-14.2 2.3-9Q1.4-7 3.3-3Q5 1 2.3 4Z"
      fill={'url(#'+id+'pin)'} stroke="#513346" strokeWidth=".42"/>
    <path d="M-2.1-8Q0-7.6 2.1-8M-2.4-6.2Q0-5.7 2.4-6.2" fill="none" stroke="#db1641" strokeWidth="1.3"/>
    <path d="M-2.3-1V1M-1.3-10V-11" stroke="#fff" strokeWidth=".8" strokeLinecap="round" opacity=".9"/>
  </g></g>
}
