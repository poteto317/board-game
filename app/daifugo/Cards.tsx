import {useId} from 'react'
import {face,label,rank,red,suit} from '../../lib/daifugo/cards'

const paths=[
  'M0-24C-7-15-22-8-22 4C-22 16-9 21-2 10C-3 16-4 19-10 23H10C4 19 3 16 2 10C9 21 22 16 22 4C22-8 7-15 0-24Z',
  'M0 22C-7 13-23 3-23-8C-23-22-7-26 0-14C7-26 23-22 23-8C23 3 7 13 0 22Z',
  'M0-25L19 0L0 25L-19 0Z',
  'M-6-4A11 11 0 1 1 6-4A11 11 0 1 1 2 10Q3 19 10 23H-10Q-3 19-2 10A11 11 0 1 1-6-4Z'
]
export function Mark({card,x=0,y=0,scale=1}:{card:number;x?:number;y?:number;scale?:number}){
  return <path d={paths[suit(card)]} transform={'translate('+x+' '+y+') scale('+scale+')'}/>
}
function Crown({x,y,scale=1}:{x:number;y:number;scale?:number}){
  return <g transform={'translate('+x+' '+y+') scale('+scale+')'}>
    <path fill="#cf8327" d="M-25-11L-17 15H17L25-11L11-1L0-18L-11-1Z"/>
    <path fill="#ffe59a" d="M-25-11L-12 4L-2 7L0-18L-10 2L-16-4ZM0 7L14 4L25-11L10-1L0-18Z"/>
    <path d="M-18 11H18M-16 17H16" stroke="#f6c663" strokeWidth="3" strokeLinecap="round"/>
    <path d="M0-5L4 1L0 7L-4 1Z" fill="#ae3137"/>
    {[-24,0,24].map(d=><circle key={d} cx={d} cy={d?-12:-18} r="3.6" fill="#ffe495"/>)}
  </g>
}
function Joker(){
  return <g>
    <path fill="#423285" d="M1 17L-20-8Q-19-20 0-7Q19-20 20-8L10 15L-10 15Z"/>
    <path fill="#e39220" d="M-9 4L0-20L9 4Z"/>
    {[-20,0,20].map(d=><circle key={d} cx={d} cy={d?-9:-19} r="4" fill="#ecab36"/>)}
    <path d="M-11 11L11 11" stroke="#9d81d9" strokeWidth="4" strokeLinecap="round"/>
  </g>
}
export function Face({card}:{card:number}){
  const n=rank(card)
  if(n===16)return <Joker/>
  if(n>=11&&n<=13)return <>
    <path d="M0-27L21 0L0 27L-21 0Z" fill="currentColor" opacity=".08"/>
    <Crown x={0} y={-9} scale={.75}/><Mark card={card} scale={.5} y={12}/>
  </>
  return <Mark card={card} scale={n===14?1:.85}/>
}
function Front({card}:{card:number}){
  const n=rank(card)
  return <g fill={n===16?'#5140a0':red(card)?'#cc3541':'#192637'}>
    {n===16?<text y="-18" fontSize="11" fontFamily="Georgia,serif" fontWeight="bold" textAnchor="middle">JOKER</text>:
      [0,180].map(angle=><g key={angle} transform={'rotate('+angle+')'}>
        <text x="-24" y="-26" fontWeight="bold" fontFamily="Georgia,serif" textAnchor="middle" fontSize="17">{face(n)}</text>
        <Mark card={card} x={-24} y={-17} scale={.2}/>
      </g>)}
    <g transform={n===16?'translate(0 7) scale(.89)':'scale(.83)'}><Face card={card}/></g>
  </g>
}
function ReadingFace({id}:{id:number}){
  const n=rank(id)
  if(n===16)return <g>
    <text textAnchor="middle" fontWeight="bold" fontFamily="Georgia,serif" fontSize="15" fill="#4e358a" y="-18">JOKER</text>
    <g transform="translate(0 11) scale(1.12)"><Joker/></g>
  </g>
  return <g fill="currentColor">
    <text x="-5" y="-6" textAnchor="middle" fontWeight="bold" fontFamily="Georgia,serif" fontSize={n===10?33:38}>{face(n)}</text>
    <Mark card={id} x={23} y={-32} scale={.29}/>
    <g transform="translate(0 19) scale(.8)"><Face card={id}/></g>
  </g>
}
export function Card({id,mini=false}:{id:number;mini?:boolean}){
  return <span className={'df-face'+(mini?' mini':'')+(red(id)?' red':'')+(id>=52?' wild':'')} role="img" aria-label={label(id)}>
    <svg viewBox="-35 -46 70 92" aria-hidden="true"><ReadingFace id={id}/></svg>
  </span>
}
export function Cards({cards}:{cards:number[]}){
  return <span className="df-cards">{cards.map(id=><Card key={id} id={id} mini/>)}</span>
}

export function CardArt(){
  const uid=useId().replace(/[^a-z0-9]/gi,'')
  const name=(suffix:string)=>'df'+uid+suffix
  const url=(suffix:string)=>'url(#'+name(suffix)+')'
  return <svg className="df-art" aria-hidden="true" viewBox="0 0 320 240" preserveAspectRatio="xMidYMid slice">
    <defs>
      <radialGradient id={name('felt')} cx=".46" cy=".27" r=".83">
        <stop stopColor="#36997e"/><stop offset=".65" stopColor="#0d584e"/><stop offset="1" stopColor="#063a36"/>
      </radialGradient>
      <linearGradient id={name('paper')} x1=".2" x2=".82" y2="1">
        <stop stopColor="#fff"/><stop offset=".63" stopColor="#fff9e8"/><stop offset="1" stopColor="#dacebc"/>
      </linearGradient>
      <pattern id={name('thread')} width="9" height="9" patternUnits="userSpaceOnUse">
        <path d="M0 0L9 9M9 0L0 9" stroke="#d7fcd5" strokeWidth=".65" opacity=".15"/>
      </pattern>
    </defs>
    <path d="M0 0H320V240H0Z" fill={url('felt')}/>
    <path d="M0 0H320V240H0Z" fill={url('thread')}/>
    <g stroke="#efc984" fill="none" opacity=".55">
      <ellipse cx="160" cy="124" rx="192" ry="113" strokeWidth="2"/>
      <ellipse cx="160" cy="124" rx="186" ry="108" strokeDasharray="3 4"/>
    </g>
    {[[13,-32],[39,-16],[44,0],[45,16],[40,32]].map(([c,angle])=>
      <g key={c} transform={'rotate('+angle+' 160 229) translate(160 113) scale(1.30)'}>
        <rect x="-38" y="-41" width="78" height="100" rx="7" fill="#021e20" opacity=".26"/>
        <rect x="-38" y="-46" width="76" height="100" rx="6" fill="#c1ad89"/>
        <rect x="-38" y="-48" width="76" height="100" rx="6" stroke="#cabf9f" fill={url('paper')}/>
        <path d="M-19-39H28V19M19 43H-28V-15" stroke="#d5ae6d" fill="none" opacity=".7"/>
        <g transform="translate(0 2)"><Front card={c}/></g>
      </g>)}
    <g transform="translate(150 178) rotate(-10)">
      <circle r="33" fill="#503a20" opacity=".4" cy="4"/>
      <circle r="31" fill="#d79636" stroke="#ffdf84" strokeWidth="3"/>
      <circle r="26" fill="#17483f" stroke="#87532b" strokeWidth="2"/>
      <Crown x={0} y={1} scale={.8}/>
    </g>
  </svg>
}
