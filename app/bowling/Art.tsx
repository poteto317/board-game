import {useId} from 'react'
import {Lighting,LanePin} from './Deck'
import {RollingBall} from './RollingBall'
import {Clock3,Play,UsersRound} from 'lucide-react'

export function BowlingIcon(){
  return <svg aria-hidden="true" viewBox="0 0 26 26" width="25" height="25">
    <g transform="rotate(14 16 12)">
      <path d="M12 23Q9 18 12 12Q15 7 14 5C12 0 21 0 19 5Q18 7 21 12Q24 18 21 23Z" fill="#fff5e3"/>
      <path d="M14 7H19M13 10H20" stroke="#d02952" strokeWidth="1.8"/>
    </g>
    <circle cx="9" cy="16" r="8.3" fill="#8675ff" stroke="#14132b"/>
    <path d="M3 15Q4 11 8 10" stroke="#d0dfff" strokeWidth="1.6" fill="none"/>
    <g fill="#17112c"><circle cx="8" cy="14" r="1.3"/><circle cx="12" cy="13" r="1.3"/><circle cx="11" cy="17" r="1.4"/></g>
  </svg>
}

export function BowlingArt(){
  const id=useId()
  return <div className="cover bowling">
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <Lighting id={id}/>
      <rect width="320" height="180" fill="#231438"/>
      <path d="M0 8H320M0 24H320M0 42H320" stroke={'url(#'+id+'neon)'} strokeWidth="3"/>
      <path d="M0 49H320V180H0Z" fill={'url(#'+id+'side)'}/>
      <path d="M91 50H229L330 180H-10Z" fill={'url(#'+id+'wood)'}/>
      <path d="M91 50 -10 180M229 50 330 180" stroke="#221b39" strokeWidth="18"/>
      <path d="M75 50 -30 174M245 50 350 174" stroke={'url(#'+id+'neon)'} strokeWidth="6"/>
      {Array.from({length:13},(_,i)=><path key={i} d={'M'+(160+(i-6)*10)+' 50L'+(160+(i-6)*24)+' 180'}
        stroke="#89332d" opacity=".3" strokeWidth="1.2"/>)}
      <ellipse cx="160" cy="63" rx="147" ry="65" fill={'url(#'+id+'light)'}/>
      <path d="M103 98 44 67 93 79 59 20 117 77 100 6 149 74 169 16 175 74 242 12 212 75 284 46 228 102Z"
        fill="#ffdd78" opacity=".87"/>
      {[[69,92,-55,3.7],[126,85,-20,4.6],[182,67,19,4.25],[229,83,53,4.05],[218,111,28,3.7]].map(([x,y,a,k])=>
        <g key={x} transform={'translate('+x+' '+y+') rotate('+a+') scale('+k+')'}><LanePin id={id} down={false} left={false}/></g>)}
      <path d="M67 180 143 100H188L172 180Z" fill="#9658f4" opacity=".52"/>
      <path d="M69 170 109 135M86 174 111 152M176 169 185 144" stroke="#fff5e1" strokeLinecap="round" strokeWidth="3.5"/>
      <g transform="translate(148 114) rotate(18) scale(3.8)"><RollingBall id={id} y={0} charge={0} active={false}/></g>
      <path d="M248 112 252 122 264 125 252 129 249 140 245 129 234 126 245 122ZM86 26 89 33 96 35 89 38 86 45 83 38 76 35 83 33Z" fill="#fff5bb"/>
    </svg>
  </div>
}

export function BowlingCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card bowling" aria-label="ボウリング" onClick={open} disabled={disabled}>
    <BowlingArt/>
    <span className="game-label"><span className="game-details"><strong>ボウリング</strong>
      <span className="meta"><span><UsersRound/>1〜4人</span><i/><span><Clock3/>5〜15分</span></span>
    </span><span className="play"><Play fill="currentColor" size={21}/></span></span>
  </button>
}
