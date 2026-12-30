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

export function BilliardsArt(){
  return <div className="cover billiards">
    <svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="320" height="180" fill="#3a241a"/>
      <rect x="18" y="16" width="284" height="148" rx="14" fill="#17704a" stroke="#8a5a36" strokeWidth="10"/>
      {[[24,22],[160,18],[296,22],[24,158],[160,162],[296,158]].map(([x,y])=><circle key={x+'-'+y} cx={x} cy={y} r="11" fill="#07120d"/>)}
      <path d="M30 150 108 108" stroke="#e8c48d" strokeWidth="6" strokeLinecap="round"/>
      <path d="M134 94 200 78" stroke="#fff8" strokeWidth="2" strokeDasharray="4 6"/>
      {[[0,124,97],[1,206,76],[11,229,63],[8,229,89],[3,252,50],[14,252,76],[6,252,102]]
        .map(([id,x,y])=><g key={id} transform={'translate('+x+' '+y+') scale(1.15)'}><Ball id={id}/></g>)}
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
