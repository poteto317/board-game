import {useId} from 'react'
import {Cue} from './Cloth'
import {Clock3,Play,UsersRound} from 'lucide-react'

export const colors=['#f7f4ea','#f3c331','#2f6fd6','#d8433a','#7a4bb3','#ef8227','#238a54','#8d2f3b','#17171c']
export const colorOf=(id:number)=>colors[id>8?id-8:id]

// Numbered and striped so the two groups never depend on colour alone.
export function Ball({id,turn=0}:{id:number;turn?:number}){
  const stripe=id>8
  return <>
    <circle r="12" fill={stripe?colors[0]:colorOf(id)} stroke="#0007" strokeWidth="1"/>
    {stripe&&<path d="M-10.4 -6H10.4Q13.6 0 10.4 6H-10.4Q-13.6 0 -10.4 -6Z" fill={colorOf(id)}/>}
    {id>0&&<g transform={'rotate('+turn+')'}>
      <circle r="6.2" fill="#fffdf6"/>
      <text y="3.4" textAnchor="middle" fontSize="9.5" fontWeight="800" fill="#17171c">{id}</text>
    </g>}
    <circle cx="-4" cy="-5" r="2.6" fill="#fff" opacity=".45"/>
  </>
}

export function EightIcon(){
  return <svg aria-hidden="true" viewBox="-14 -14 28 28" width="24" height="24">
    <Ball id={8}/><circle r="12" fill="none" stroke="currentColor" strokeWidth="1.7"/>
  </svg>
}

export function BilliardsArt(){
  const id=useId()
  return <div className="cover billiards">
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <radialGradient id={id+'felt'} cx=".55" cy=".45" r=".65">
          <stop stopColor="#23ac93"/><stop offset=".65" stopColor="#036859"/><stop offset="1" stopColor="#013531"/>
        </radialGradient>
        <radialGradient id={id+'gloss'} cx=".32" cy=".27" r=".76">
          <stop stopColor="#fffcdf" stopOpacity=".55"/><stop offset=".47" stopColor="#fff" stopOpacity="0"/>
          <stop offset=".86" stopColor="#0b0b23" stopOpacity=".39"/><stop offset="1" stopColor="#030912" stopOpacity=".78"/>
        </radialGradient>
        <linearGradient id={id+'rim'} x2=".15" y2="1">
          <stop stopColor="#754628"/><stop offset=".42" stopColor="#ffd890"/><stop offset=".78" stopColor="#b07235"/><stop offset="1" stopColor="#5c2e1e"/>
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={'url(#'+id+'felt)'}/>
      <g transform="rotate(-17 160 90)">
        <path d="M-60 10H360V-70H-60Z" fill="#733d26" stroke={'url(#'+id+'rim)'} strokeWidth="4"/>
        <path d="M-60 12H360L344 25H-60Z" fill="#0d4d3e" stroke="#0b3931" strokeWidth="3"/>
        <path d="M-60 12H360" stroke="#2b9975" strokeWidth="6"/>
        <path d="M32 2 37-4 42 2 37 8ZM95 2 100-4 105 2 100 8ZM158 2 163-4 168 2 163 8Z" fill="#ffe5ae"/>
        <circle cx="263" cy="22" r="27" fill="#2f1917" stroke={'url(#'+id+'rim)'} strokeWidth="4"/>
        <circle cx="263" cy="22" r="21" fill="#030d13"/>
        <path d="M-6 137H382M69 85a52 52 0 0 1 0 104" stroke="#bcffed" strokeWidth="1.6" fill="none" opacity=".2"/>
      </g>
      <path d="M102 112 244 53" stroke="white" strokeOpacity=".75" strokeWidth="2.2" strokeDasharray="4 7" strokeLinecap="round"/>
      <Cue point={{x:103,y:116}} aim={{dx:1,dy:-.48}} charge={12}/>
      {[[3,155,42,1.58,-22],[9,253,110,2.14,23],[2,232,51,1.67,18],[8,188,87,2.9,-13],[0,102,114,2.18,0]].map(([n,x,y,k,a])=>
        <g key={n} transform={'translate('+x+' '+y+') scale('+k+')'}>
          <ellipse cx="1" cy="4" rx="12" ry="11.5" fill="#00151d88"/>
          <g transform={'rotate('+a+')'}><Ball id={n}/></g>
          <circle r="12" fill={'url(#'+id+'gloss)'}/>
          <path d="M-9-4Q-7-9-2-9" fill="none" stroke="#fff" strokeWidth=".85" strokeLinecap="round" opacity=".76"/>
        </g>)}
      <path d="M158 56 165 65 177 66 166 70 163 80 160 71 148 70 158 66Z" fill="#fff1ae"/>
    </svg>
  </div>
}

export function BilliardsCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card billiards" aria-label="ビリヤード" onClick={open} disabled={disabled}>
    <BilliardsArt/>
    <span className="game-label"><span className="game-details"><strong>ビリヤード</strong>
      <span className="meta"><span><UsersRound/>1〜2人</span><i/><span><Clock3/>5〜15分</span></span>
    </span><span className="play"><Play fill="currentColor" size={21}/></span></span>
  </button>
}
