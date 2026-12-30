import {useId} from 'react'
import {Clock3,Play,UsersRound} from 'lucide-react'
import {face,rank,red} from '../../lib/daifugo/cards'
import {Face,Mark} from '../daifugo/Cards'

const sparkle='M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10'
const corners=[0,90,180,270]
export const useArtId=()=>'mm'+useId().replace(/[^a-z0-9]/gi,'')

// One reusable engraving per board keeps even the full deck light.
export function BackDesign({id}:{id:string}){
  return <defs>
    <linearGradient id={id+'blue'} x1="0" x2=".9" y2="1">
      <stop stopColor="#6457b8"/><stop offset=".5" stopColor="#423b91"/><stop offset="1" stopColor="#28275e"/>
    </linearGradient>
    <linearGradient id={id+'gold'} x1=".25" x2=".7" y2="1">
      <stop stopColor="#fff5cb"/><stop offset=".48" stopColor="#ffda89"/><stop offset="1" stopColor="#df9952"/>
    </linearGradient>
    <symbol id={id} viewBox="0 0 80 106">
      <rect x="1" y="1" width="78" height="104" rx="7" fill={'url(#'+id+'blue)'} stroke="#cdc3ff" strokeWidth="1.8"/>
      <g fill="none" stroke="#efc88d">
        <path opacity=".84" d="M13 5H67Q67 13 75 13V93Q67 93 67 101H13Q13 93 5 93V13Q13 13 13 5Z"/>
        <path opacity=".38" d="M9 44Q12 22 40 14Q68 22 71 44M9 62Q12 84 40 92Q68 84 71 62"/>
        <circle cx="40" cy="53" r="23.5" strokeDasharray="1 3" strokeWidth="1.5"/>
        <circle cx="40" cy="53" r="19.5" opacity=".7"/>
        <path d="M40 22 46 47 66 53 46 59 40 84 34 59 14 53 34 47Z" fill="#23275e" strokeLinejoin="round"/>
      </g>
      <g fill={'url(#'+id+'gold)'}>
        {[0,180].map(a=><g key={a} transform={'rotate('+a+' 40 53)'}>
          <path d="M40 8 43 13 40 18 37 13Z M8 5 10 8 8 11 6 8Z M72 5 74 8 72 11 70 8Z"/>
          <path d={sparkle} transform="translate(17 21) scale(.48)"/>
          <circle cx="61" cy="20" r="1.4"/>
        </g>)}
        {corners.map(a=><path key={a} transform={'rotate('+a+' 40 53)'} d="M40 53 23 36 34 41 38 48Z M40 53 57 36 52 47 45 51Z"/>)}
        <path d="M40 26Q42 51 63 53Q42 55 40 80Q38 55 17 53Q38 51 40 26"/>
      </g>
      <path fill="#fff5cd" d={sparkle} transform="translate(40 53) scale(1.35)"/>
      <path fill="#6451a7" d="M40 47 44 53 40 59 36 53Z"/>
    </symbol>
  </defs>
}

export function Front({id}:{id:number}){
  const n=rank(id)
  return <svg className="mm-front" viewBox="0 0 80 106" aria-hidden="true">
    <rect width="80" height="106" rx="7" fill="#fffcf1"/>
    <g fill={red(id)?'#c82d48':'#181e40'}>
      <rect fill="none" stroke={red(id)?'#cd5260':'#524679'} opacity=".36" x="4" y="4" width="72" height="98" rx="4"/>
      <text fontFamily="Georgia, 'Times New Roman', serif" x="40" y="53" textAnchor="middle" fontWeight="bold" fontSize={n===10?53:61}>{face(n)}</text>
      <g transform="translate(40 79) scale(.76)"><Face card={id}/></g>
    </g>
  </svg>
}

export function MemoryArt(){
  const u=useArtId()
  return <span className="cover memory" aria-hidden="true">
    <svg viewBox="0 0 360 250" preserveAspectRatio="xMidYMid slice">
      <BackDesign id={u}/>
      <defs>
        <radialGradient id={u+'sky'} cx=".48" cy=".65" r=".77">
          <stop stopColor="#eea8e7"/><stop offset=".39" stopColor="#9560d5"/><stop offset=".76" stopColor="#4d3d9c"/><stop offset="1" stopColor="#232656"/>
        </radialGradient>
        <linearGradient id={u+'paper'} x1="0" x2=".5" y2="1">
          <stop stopColor="white"/><stop offset="1" stopColor="#fff2d8"/>
        </linearGradient>
      </defs>
      <rect width="360" height="250" fill={'url(#'+u+'sky)'}/>
      {Array.from({length:66},(_,i)=><circle key={i} cx={i*103%360} cy={i*i*7%249} r={.5+i%4*.35} fill="#fff6d0" opacity={.26+i%5*.14}/>)}
      <path fill="#ffde96" d="M68 36a23 23 0 1 0 26 29A25 25 0 0 1 68 36Z"/>
      <g stroke="#fcd49e" opacity=".55" fill="none" transform="rotate(-14 180 126)">
        <ellipse cx="180" cy="126" rx="179" ry="63"/>
        <ellipse cx="180" cy="126" rx="171" ry="58" strokeDasharray="3 7"/>
      </g>
      {[0,1].map(i=><use key={i} href={'#'+u} width="104" height="138"
        transform={i?'translate(272 137) rotate(31) translate(-52 -69)':'translate(87 138) rotate(-31) translate(-52 -69)'}/>)}
      {[44,45].map((id,i)=><g key={id} transform={i?'translate(223 119) rotate(13)':'translate(133 121) rotate(-12)'}>
        <rect x="-54" y="-68" width="117" height="158" rx="12" fill="#251853" opacity=".46"/>
        <rect x="-56" y="-72" width="112" height="153" rx="11" fill="#e3c694"/>
        <rect x="-56" y="-77" width="112" height="154" rx="11" fill={'url(#'+u+'paper)'} stroke="white"/>
        <g fill={i?'#da314e':'#1d2648'}>
          <rect x="-51" y="-72" width="102" height="144" rx="8" stroke={i?'#e88c94':'#9590af'} opacity=".65" fill="none"/>
          <Mark card={id} scale={1.55}/>
          {[0,180].map(a=><g transform={'rotate('+a+')'} key={a}>
            <text fontFamily="Georgia, serif" x="-36" y="-41" fontSize="33" fontWeight="bold" textAnchor="middle">A</text>
            <Mark card={id} x={-36} y={-28} scale={.32}/>
          </g>)}
        </g>
      </g>)}
      {[[28,121,1.1],[122,37,.7],[178,44,1.4],[307,75,1.6],[324,119,.7],[63,197,1.5],[264,195,.9],[168,181,1.6]].map(([x,y,s])=>
        <path key={x} transform={'translate('+x+' '+y+') scale('+s+')'} fill="#fff3aa" stroke="#ffbd6e" strokeWidth=".7" d={sparkle}/>)}
    </svg>
  </span>
}

export function MemoryCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card memory" aria-label="神経衰弱" onClick={open} disabled={disabled}>
    <MemoryArt/>
    <span className="game-label"><span className="game-details"><strong>神経衰弱</strong>
      <span className="meta"><span><UsersRound/>1〜4人</span><i/><span><Clock3/>3〜15分</span></span>
    </span><span className="play"><Play fill="currentColor" size={21}/></span></span>
  </button>
}
