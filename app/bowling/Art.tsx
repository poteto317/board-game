import {Clock3,Play,UsersRound} from 'lucide-react'

export function Pin({down=false}:{down?:boolean}){
  return <g className={down?'bw-pin down':'bw-pin'}>
    <circle r="4.6" fill="#fdfaf2" stroke="#0006" strokeWidth=".6"/>
    <circle r="2.7" fill="none" stroke="#d8433a" strokeWidth="1.3"/>
  </g>
}
export function Ball(){
  return <g>
    <circle r="8" fill="#3d5bd0" stroke="#0007" strokeWidth=".8"/>
    <circle cx="-2" cy="-3" r="1.3" fill="#0b1238"/>
    <circle cx="2.2" cy="-3.4" r="1.3" fill="#0b1238"/>
    <circle cx=".4" cy="1" r="1.3" fill="#0b1238"/>
    <path d="M-6-2Q-5-6-1-7" stroke="#fff8" strokeWidth="1.4" fill="none" strokeLinecap="round"/>
  </g>
}

export function BowlingArt(){
  return <div className="cover bowling">
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="180" fill="#1d1836"/>
      <path d="M96 0H224L292 180H28Z" fill="#d9a963"/>
      <path d="M128 0 100 180M160 0V180M192 0 220 180" stroke="#8a5a2c55" strokeWidth="2"/>
      {[[124,22],[148,22],[172,22],[196,22],[136,38],[160,38],[184,38],[148,56],[172,56],[160,76]].map(([x,y])=>
        <g key={x+'-'+y} transform={'translate('+x+' '+y+') scale(2)'}><Pin/></g>)}
      <g transform="translate(142 134) scale(2.8)"><Ball/></g>
      <path d="M150 112Q176 96 166 82" stroke="#fff9" strokeWidth="3" strokeDasharray="5 7" fill="none"/>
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
