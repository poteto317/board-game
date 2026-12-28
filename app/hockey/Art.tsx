import {useId} from 'react'
import {Clock3,Play,UsersRound} from 'lucide-react'

function Mallet({id,red=false}:{id:string;red?:boolean}){
  const [light,lit,main,dark,edge]=red?
    ['#fffadd','#ffaaa4','#ff354e','#a1093b','#470327']:
    ['#f4ffff','#7fffff','#00bdfd','#0069c5','#092365']
  return <g transform={red?'translate(446 178) scale(.85)':'translate(147 285)'}>
    <defs>
      <linearGradient id={id+'rim'}>
        {[dark,main,light,main,dark,edge,dark].map((c,i)=><stop offset={i/6} key={i} stopColor={c}/>)}
      </linearGradient>
      <radialGradient id={id+'cap'} cx=".28" cy=".12" r=".9">
        <stop stopColor={light}/><stop offset=".26" stopColor={lit}/><stop offset=".64" stopColor={main}/><stop offset="1" stopColor={dark}/>
      </radialGradient>
    </defs>
    <ellipse cy="9" rx="115" ry="54" fill="#020521" opacity=".75"/>
    <ellipse cy="11" rx="104" ry="45" fill={main} opacity=".28"/>
    <path d="M-103-23v20a103 49 0 0 0 206 0v-20" fill={'url(#'+id+'rim)'}/>
    <ellipse cy="-21" rx="103" ry="49" fill={'url(#'+id+'cap)'} stroke={lit} strokeWidth="3"/>
    <ellipse cy="-22" rx="90" ry="40" fill="none" stroke={light} strokeWidth="2" opacity=".7"/>
    <ellipse cy="-24" rx="76" ry="33" fill={dark} opacity=".8"/>
    <path d="M-63-29Q-42-53-42-94H42Q42-53 63-29C65 6-65 6-63-29" fill={'url(#'+id+'rim)'}/>
    <ellipse cy="-94" rx="42" ry="22" fill={'url(#'+id+'cap)'} stroke={lit} strokeWidth="3"/>
    <path d="M-35-96Q-19-114 9-110M-85 2Q-53 25-1 24" stroke={light} strokeWidth="5" fill="none" strokeLinecap="round"/>
    <ellipse cy="-92" rx="30" ry="13" fill="none" stroke={light} opacity=".6" strokeWidth="1.8"/>
  </g>
}

export function HockeyArt(){
  const id=useId()
  return <span className="cover hockey" aria-hidden="true">
    <svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" fill="none">
      <defs>
        <linearGradient id={id+'felt'} x2="1" y2=".65">
          <stop stopColor="#0096bc"/><stop offset=".5" stopColor="#163c75"/><stop offset="1" stopColor="#721c55"/>
        </linearGradient>
        <pattern id={id+'dots'} width="18" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(-15)">
          <ellipse cx="2" cy="3" rx="2" ry="1.45" fill="#061035" opacity=".54"/>
        </pattern>
        <linearGradient id={id+'gold'} x2="0" y2="1">
          <stop stopColor="#fff7a4"/><stop offset=".72" stopColor="#ffc735"/><stop offset="1" stopColor="#ef7618"/>
        </linearGradient>
      </defs>
      <path fill={'url(#'+id+'felt)'} d="M0 0h600v400H0z"/>
      <path fill={'url(#'+id+'dots)'} d="M0 0h600v400H0z"/>
      <g transform="rotate(-15 300 200)">
        <g stroke="#bcf6ff" opacity=".62">
          <path d="M300-100V500M-70 23H700M-70 377H700" strokeWidth="4"/>
          <ellipse cx="300" cy="200" rx="120" ry="74" strokeWidth="5"/>
          <ellipse cx="300" cy="200" rx="110" ry="68" strokeWidth="1.6"/>
        </g>
        <path d="M0 8H600M0 392H600" stroke="#a6faff" strokeWidth="8"/>
      </g>
      <Mallet id={id+'r'} red/>
      <Mallet id={id+'b'}/>
      <g transform="translate(302 239) rotate(-16)">
        <path d="M26-18L194-32 28-3M33 5L153-4 33 15" fill="#ffcb49" opacity=".6"/>
        <path d="M34-9L145-18M47 2L193-12" stroke="#fff6ba" strokeWidth="4" strokeLinecap="round"/>
        <ellipse cy="21" rx="54" ry="26" fill="#100929" opacity=".72"/>
        <path d="M-52-3V13a52 25 0 0 0 104 0V-3" fill="#f47712" stroke="#ffa025" strokeWidth="2"/>
        <ellipse rx="52" ry="25" fill={'url(#'+id+'gold)'} stroke="#fffbb0" strokeWidth="3"/>
        <ellipse rx="38" ry="17" stroke="#fff9af" strokeWidth="3"/>
      </g>
      <path d="M224 123l5 15 15 4-15 4-5 15-4-15-15-4 15-4ZM507 211l3 10 11 3-11 4-3 10-4-10-9-4 9-3Z" fill="#f2fdff"/>
    </svg>
  </span>
}

export function HockeyCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card hockey" aria-label="エアホッケー" onClick={open} disabled={disabled}>
    <HockeyArt/>
    <span className="game-label">
      <span className="game-details"><strong>エアホッケー</strong>
        <span className="meta"><span><UsersRound/>1〜2人</span><i/><span><Clock3/>1〜3分</span></span>
      </span>
      <span className="play"><Play fill="currentColor" size={21}/></span>
    </span>
  </button>
}
