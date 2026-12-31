import {PokerArt} from './poker/Art'
import {CardArt} from './daifugo/Cards'
import {MahjongArt} from './mahjong/Tile'
import type {RoomKind} from '../lib/roomKinds'
import {renderUnoArt} from './uno/uiBridge'
import {BowlingArt} from './bowling/Art'
import {BilliardsArt} from './billiards/Art'
import {MemoryArt} from './memory/Art'
import {SpeedArt} from './speed/Art'
import {TagArt} from './tag/Art'
import {HockeyArt} from './hockey/Art'

export {pieceNames} from '../lib/notation'

export function BrandIcon({size=42}:{size?:number}){
  // The standalone HTML embeds this local SVG directly as a data URL.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/favicon.svg" alt="" width={size} height={size}/>
}

// Each silhouette shares the same base and proportions. Keep the contour
// legible on both tile colours without relying on platform chess fonts.
export function Chessman({piece}:{piece:string}){
  const light=piece[0]==='w', p=piece[1]
  const stroke=light?'#3a2e50':'#171326', ink=light?'#554569':'#c6b9e2'
  const base=<path d="M13 46 C13 43 17 42 18 39 L46 39 C47 42 51 43 51 46 L51 49 Q55 51 55 56 Q55 58 51 58 H13 Q9 58 9 56 Q9 51 13 49 Z"/>
  return <svg aria-hidden="true" viewBox="0 0 64 64" className={'man '+(light?'ivory':'onyx')} strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" stroke={stroke} fill={light?'#fffaf2':'#272238'}>
    {p==='p'&&<><path d="M24 24 A10.3 10.3 0 1 1 40 24 Q45 28 42 32 L38 34 Q39 43 47 48 Q52 51 51 57 H13 Q12 51 17 48 Q25 43 26 34 L22 32 Q19 28 24 24 Z"/><path d="M24 32 H40 M18 49 H46" stroke={ink} strokeWidth="2" fill="none"/></>}
    {p==='r'&&<><path d="M14 8 H22 V16 H28 V8 H36 V16 H42 V8 H50 V23 L44 29 V41 L48 45 H16 L20 41 V29 L14 23 Z"/>{base}<path d="M17 23 H47 M21 29 H43 M19 40 H45" stroke={ink} strokeWidth="2"/></>}
    {p==='n'&&<><path d="M14 43 Q15 35 28 29 L26 25 L17 31 Q14 34 10 30 L8 26 L17 16 L21 10 L20 5 L29 9 C47 9 53 24 50 45 Z"/>{base}<path d="M35 15 Q46 21 43 36 M19 26 L15 28" stroke={ink} strokeWidth="2.4" fill="none"/><circle cx="23" cy="18" r="2.2" stroke="none" fill={ink}/></>}
    {p==='b'&&<><circle cx="32" cy="8" r="4"/><path d="M32 11 Q18 20 18 28 Q18 33 24 35 L21 41 H43 L40 35 Q46 33 46 28 Q46 20 32 11 Z"/>{base}<path d="M25 35 H39 M27 16 L34 26" strokeWidth="2.8" stroke={ink}/></>}
    {p==='q'&&<><path d="M20 41 Q16 28 8 17 L21 26 L19 12 L28 24 L32 8 L36 24 L45 12 L43 26 L56 17 Q48 28 44 41 Z"/>{[[8,16],[19,11],[32,8],[45,11],[56,16]].map(([x,y])=><circle key={x} cx={x} cy={y} r="3.3"/>)}{base}<path d="M19 34 Q32 31 45 34 M20 40 Q32 37 44 40" stroke={ink} strokeWidth="2" fill="none"/></>}
    {p==='k'&&<><path d="M29 4 H35 V9 H41 V15 H35 V24 H29 V15 H23 V9 H29 Z"/><path d="M20 41 C12 34 8 28 13 23 Q20 17 28 25 Q29 20 32 20 Q35 20 36 25 Q44 17 51 23 C56 28 52 34 44 41 Z"/>{base}<path d="M20 37 Q32 33 44 37 M32 24 V33 M19 41 H45" stroke={ink} strokeWidth="2" fill="none"/></>}
    {p!=='p'&&<path d="M15 49 H49" strokeWidth="2.1" stroke={ink}/>}
  </svg>
}

export function Art({kind}:{kind:RoomKind}) {
  const uno=renderUnoArt(kind)
  if(uno)return uno
  if(kind==='bowling')return <BowlingArt/>
  if(kind==='billiards')return <BilliardsArt/>
  if(kind==='memory')return <MemoryArt/>
  if(kind==='speed')return <SpeedArt/>
  if(kind==='tag')return <TagArt/>
  if(kind==='hockey')return <HockeyArt/>
  return <span className={'cover '+kind} aria-hidden="true">
    {kind==='poker'?<PokerArt/>:kind==='daifugo'?<CardArt/>:kind==='mahjong'?<MahjongArt/>:<img draggable="false" alt="" src={'/'+kind+'.webp'} width="900" height="675"/>}
    <svg className="glint" viewBox="0 0 89 78" fill="white">
      <path d="M29 7 Q30 33 51 34 Q31 36 29 61 Q27 36 7 34 Q27 33 29 7M60 34 Q60 47 72 48 Q60 49 60 62 Q58 50 48 48 Q59 47 60 34"/>
    </svg>
  </span>
}

export function TicketArt() {
  return <svg aria-hidden="true" viewBox="0 0 116 102" className="ticket-art">
    <defs><linearGradient id="face" x2=".25" y2=".96"><stop stopColor="#f1dfff"/><stop offset=".49" stopColor="#cbb5ff"/><stop offset="1" stopColor="#9e83fa"/></linearGradient>
      <path id="ticket" d="M19 26 Q19 20 25 20 H90 Q96 20 96 26 V37 A9 9 0 0 0 96 55 V66 Q96 72 90 72 H25 Q19 72 19 66 V55 A9 9 0 0 0 19 37 Z"/></defs>
    <g transform="rotate(-21 56 52)">
      <use href="#ticket" fill="#6751b4" transform="translate(0 6)"/>
      <use href="#ticket" fill="url(#face)" stroke="#e5d7ff" strokeWidth="1.5"/>
      <path d="M71 23V69" stroke="#7861c6" strokeWidth="3.6" strokeLinecap="round" strokeDasharray="3 7"/>
      <path d="M46 30 Q48 44 61 46 Q47 48 46 62 Q44 48 31 46 Q44 44 46 30" fill="#50399a"/>
    </g>
    <path d="M19 8 Q19 17 28 18 Q20 18 19 29 Q18 19 10 18 Q18 17 19 8M99 66 Q100 78 110 79 Q100 81 99 93 Q97 81 87 79 Q97 78 99 66" fill="#ddcfff"/>
  </svg>
}
