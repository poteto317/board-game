import {useId} from 'react'

const spade='M0-29C-7-19-27-9-27 5C-27 20-10 24-3 12Q-4 22-13 27H13Q4 22 3 12C10 24 27 20 27 5C27-9 7-19 0-29Z'
const heart='M0 26C-7 15-27 3-27-10C-27-27-8-30 0-15C8-30 27-27 27-10C27 3 7 15 0 26Z'
const gold='#ffcf79'

function Ace({red=false}:{red?:boolean}){
  const shape=red?heart:spade
  return <g fill={red?'#c32e4c':'#231b3a'}>
    <rect width="101" height="141" x="-47" y="-64" rx="9" fill="#130623" opacity=".45"/>
    <rect width="100" height="140" x="-50" y="-67" rx="9" fill="#b68f7e"/>
    <rect width="100" height="140" x="-50" y="-70" rx="9" fill="#fff8e8" stroke="#ffdfba" strokeWidth="1.8"/>
    <path stroke="#d6a257" fill="none" d="M-22-63H35L43-55V28M22 63H-35L-43 55V-28"/>
    {[0,180].map(a=><g transform={'rotate('+a+')'} key={a}>
      <text x="-36" y="-46" fontWeight="bold" fontFamily="Georgia,serif" textAnchor="middle" fontSize="24">A</text>
      <path d={shape} transform="translate(-36 -35) scale(.25)"/>
    </g>)}
    <path d={shape} transform="scale(1.19)"/>
    <path d={shape} transform="scale(.92)" fill="none" stroke="#eec073" strokeWidth="1.3"/>
    <path d="M0-14L4-4L12 0L4 4L0 14L-4 4L-12 0L-4-4Z" fill={gold}/>
  </g>
}

function Stack({n,paint,x,y}:{n:number;paint:string;x:number;y:number}){
  return <g transform={'translate('+x+' '+y+')'}>
    <ellipse cx="4" cy="5" rx="41" ry="22" fill="#100621" opacity=".56"/>
    {Array.from({length:n},(_,i)=><g key={i} transform={'translate(0 '+(-i*7)+') scale(1 .58)'}>
      <circle r="35" fill={paint} stroke="#331831" strokeWidth="2"/>
      <circle r="30.5" fill="none" stroke="#fff0cd" strokeWidth="8" strokeDasharray="12 12"/>
      <circle r="35" opacity=".28" fill="#17072d"/>
    </g>)}
    <g transform={'translate(0 '+(1-n*7)+') scale(1 .58)'}>
      <circle r="35" fill={paint} stroke={gold} strokeWidth="1.2"/>
      <circle r="30.5" fill="none" stroke="#fff0cd" strokeWidth="8" strokeDasharray="12 12"/>
      <circle r="23" fill="#260928" fillOpacity=".22" stroke={gold} strokeWidth="2"/>
      <circle r="19.5" fill="none" stroke={gold} strokeDasharray="2 3"/>
      <path d={spade} transform="scale(.48)" fill="#fff0cd"/>
    </g>
  </g>
}

export function PokerArt(){
  const id=useId()
  return <svg className="pk-art" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id={id+'velvet'} cx=".44" cy=".42" r=".74">
        <stop stopColor="#ae4973"/><stop offset=".6" stopColor="#692e5d"/><stop offset="1" stopColor="#311c42"/>
      </radialGradient>
      <pattern id={id+'diamond'} width="16" height="24" patternUnits="userSpaceOnUse">
        <path d="M0 12L8 0L16 12L8 24Z" stroke="#ffcbcb" strokeWidth=".8" opacity=".16" fill="none"/>
      </pattern>
    </defs>
    <path fill={'url(#'+id+'velvet)'} d="M0 0H320V240H0Z"/>
    <path fill={'url(#'+id+'diamond)'} d="M0 0H320V240H0Z"/>
    <g fill="none" stroke={gold} opacity=".55">
      <ellipse cx="160" cy="118" rx="200" ry="106" strokeWidth="2"/>
      <ellipse cx="160" cy="118" rx="195" ry="101" strokeDasharray="2 4"/>
    </g>
    <g transform="translate(123 110) rotate(-20)"><Ace red/></g>
    <g transform="translate(188 101) rotate(12)"><Ace/></g>
    <Stack n={4} paint="#ab3352" x={86} y={179}/>
    <Stack n={7} paint="#534bb4" x={231} y={184}/>
    <Stack n={3} paint="#d1722e" x={163} y={195}/>
  </svg>
}
