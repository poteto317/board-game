import {useId} from 'react'
import {Clock3,Play,UsersRound} from 'lucide-react'

export function UnoArt(){
  const bgId=useId()
  return <div className="cover uno">
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#1b2a34"/>
          <stop offset="1" stopColor="#2c1d34"/>
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill={'url(#'+bgId+')'}/>
      <g transform="translate(88 92) rotate(-18)">
        <rect x="-32" y="-48" width="64" height="96" rx="10" fill="#e53935" stroke="#fff" strokeWidth="4"/>
        <ellipse rx="24" ry="38" fill="#fff" transform="rotate(24)"/>
        <text textAnchor="middle" y="13" fill="#c62828" fontSize="34" fontWeight="900">7</text>
      </g>
      <g transform="translate(158 84) rotate(-2)">
        <rect x="-36" y="-54" width="72" height="108" rx="11" fill="#181822" stroke="#fff" strokeWidth="4"/>
        <ellipse rx="27" ry="42" fill="#222334" transform="rotate(24)"/>
        <path d="M-20-6A22 22 0 0 1 0-28L0-6Z" fill="#e53935"/>
        <path d="M0-28A22 22 0 0 1 20-6L0-6Z" fill="#fdd835"/>
        <path d="M20-6A22 22 0 0 1 0 16L0-6Z" fill="#43a047"/>
        <path d="M0 16A22 22 0 0 1-20-6L0-6Z" fill="#1e88e5"/>
        <text textAnchor="middle" y="4" fill="#fff" fontSize="14" fontWeight="900" letterSpacing="1">UNO</text>
      </g>
      <g transform="translate(228 96) rotate(17)">
        <rect x="-32" y="-48" width="64" height="96" rx="10" fill="#1e88e5" stroke="#fff" strokeWidth="4"/>
        <ellipse rx="24" ry="38" fill="#fff" transform="rotate(24)"/>
        <text textAnchor="middle" y="11" fill="#1565c0" fontSize="28" fontWeight="900">+2</text>
      </g>
    </svg>
  </div>
}

export function UnoCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card uno" aria-label="UNO" onClick={open} disabled={disabled}>
    <UnoArt/>
    <span className="game-label"><span className="game-details"><strong>UNO</strong>
      <span className="meta"><span><UsersRound/>1〜4人</span><i/><span><Clock3/>3〜10分</span></span>
    </span><span className="play"><Play fill="currentColor" size={21}/></span></span>
  </button>
}
