import {useId} from 'react'
import {UsersRound,Clock3,Play} from 'lucide-react'
import {face,rank,red} from '../../lib/daifugo/cards'
import {Mark,Face} from '../daifugo/Cards'

export function Paper({id,dual=false}:{id:number;dual?:boolean}){
  const n=rank(id)
  return <svg aria-hidden="true" className={'sp-paper'+(red(id)?' crimson':'')} viewBox="0 0 80 106">
    <rect x="3" y="3" width="74" height="100" rx="6" stroke="currentColor" opacity=".16" strokeWidth=".85" fill="none"/>
    <g fill="currentColor" fontFamily="Georgia, 'Times New Roman', serif" textAnchor="middle" fontWeight="700">
      {dual?[0,180].map(a=><g key={a} transform={'rotate('+a+' 40 53)'}>
        <text x="29" y="41" fontSize={n===10?31:38}>{face(n)}</text><Mark card={id} x={62} y={29} scale={.41}/>
      </g>):<>
        <text x="35" y="49" fontSize={n===10?39:48}>{face(n)}</text><Mark card={id} x={65} y={18} scale={.31}/>
        <g transform="translate(40 79) scale(.72)"><Face card={id}/></g>
      </>}
    </g>
    {dual&&<path d="M10 53H70" stroke="currentColor" opacity=".22"/>}
  </svg>
}

export function SpeedArt(){
  const u='sp'+useId().replace(/[^a-z0-9]/gi,'')
  const paint=(id:string)=>'url(#'+u+id+')'
  return <span className="cover speed" aria-hidden="true">
    <svg viewBox="0 0 360 250" preserveAspectRatio="xMidYMid slice">
      <defs>
        <radialGradient id={u+'felt'} cx=".47" cy=".35" r=".74">
          <stop stopColor="#1ebfa3"/><stop offset=".62" stopColor="#0b777c"/><stop offset="1" stopColor="#0b344d"/>
        </radialGradient>
        <linearGradient id={u+'card'} x1=".2" y1="0" x2=".75" y2="1">
          <stop stopColor="#fff"/><stop offset=".65" stopColor="#fff9e9"/><stop offset="1" stopColor="#dfd5bf"/>
        </linearGradient>
        <linearGradient id={u+'bolt'} x1=".7" y1="0" x2=".4" y2="1">
          <stop stopColor="#fff9ac"/><stop offset=".45" stopColor="#ffdb41"/><stop offset="1" stopColor="#ff811f"/>
        </linearGradient>
      </defs>
      <rect width="360" height="250" fill={paint('felt')}/>
      <g transform="rotate(-19 180 125)">
        {Array.from({length:23},(_,i)=><path key={i} d={'M-65 '+(i*16-60)+'H425'} stroke="#4bffe2" opacity={i%3===1?.11:.22} strokeWidth={i%3===1?7:1}/>)}
        {[24,65,77,110,141,176,204].map((y,i)=><path key={i} d={'M'+(-8+i%4*21)+' '+y+'h83m138 0h106'}
          stroke={i%2?'#9afff6':'#ffe390'} strokeWidth={i%3+1} strokeLinecap="round" opacity=".85"/>)}
      </g>
      <ellipse cx="185" cy="138" rx="138" ry="94" stroke="#fff4c7" fill="none" opacity=".25" transform="rotate(-15 185 138)"/>
      {[0,1].map(i=><g key={i} transform={i?'translate(227 122) rotate(14)':'translate(127 125) rotate(-17)'}>
        <rect x="-53" y="-64" width="111" height="149" rx="12" fill="#092a3a" opacity=".35"/>
        <rect x="-54" y="-70" width="108" height="146" rx="11" fill="#c1ae8d"/>
        <rect x="-54" y="-73" width="108" height="146" rx="11" fill={paint('card')} stroke="#fff"/>
        <g fill={i?'#172a42':'#d93546'}>
          <rect x="-49" y="-68" width="98" height="136" fill="none" rx="8" stroke={i?'#29303f':'#dc5b5b'} opacity=".27"/>
          {[0,180].map(a=><g key={a} transform={'rotate('+a+')'}>
            <text x="-36" y="-42" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="27">{i?'8':'7'}</text>
            <Mark card={i?28:17} x={-36} y={-31} scale={.24}/>
          </g>)}
          <Mark card={i?28:17} scale={1.48}/>
        </g>
      </g>)}
      <g transform="rotate(6 180 120)">
        <path d="M192 49L147 136H178L158 208L220 111H188L212 49Z" stroke="#ae501a" fill="#ae501a" strokeWidth="5" strokeLinejoin="round" transform="translate(0 4)"/>
        <path d="M192 49L147 136H178L158 208L220 111H188L212 49Z" stroke="#fff9b0" strokeWidth="3" fill={paint('bolt')} strokeLinejoin="round"/>
      </g>
      {[[53,139],[290,63],[240,210],[106,46],[319,156]].map(([x,y],i)=><path key={i} transform={'translate('+x+' '+y+') scale('+(i%2?.8:1.25)+')'} fill="#fff6be" d="M0-10Q1 0 9 0Q0 1 0 10Q-1 0-9 0Q0-1 0-10"/>)}
    </svg>
  </span>
}

export function SpeedCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card speed" aria-label="スピード" onClick={open} disabled={disabled}>
    <SpeedArt/>
    <span className="game-label"><span className="game-details"><strong>スピード</strong>
      <span className="meta"><span><UsersRound/>1〜2人</span><i/><span><Clock3/>1〜3分</span></span>
    </span><span className="play"><Play fill="currentColor" size={21}/></span></span>
  </button>
}
