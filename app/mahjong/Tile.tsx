import {honors,isRed,name,numbers,rank,suits,type Tile as Face} from '../../lib/mahjong/tiles'

const ink='#102b52',red='#cf2d3e',green='#087455'
const layouts:number[][]=[
  [],[4],[1,7],[0,4,8],[0,2,6,8],[0,2,4,6,8],[0,2,3,5,6,8],
  [0,1,2,3,5,6,8],[0,1,2,3,5,6,7,8],[0,1,2,3,4,5,6,7,8]
]
const serif='"Yu Mincho","Hiragino Mincho ProN","Noto Serif CJK JP",serif'
function Pattern({tile}:{tile:Face}){
  const n=rank(tile),s=tile[0],accent=isRed(tile)?red:ink
  if(s==='z')return n===5?<g fill="none" stroke={ink}>
    <rect x="9" y="10" width="30" height="41" rx="3" strokeWidth="3"/>
    <rect x="13" y="14" width="22" height="33" rx="1" strokeWidth="1.2"/>
  </g>:<text x="24" y="44" textAnchor="middle" fontWeight="900" fontSize={n===6?34:37} fontFamily={serif}
    fill={n===6?green:n===7?red:ink}>{honors[n-1]}</text>
  if(s==='m')return <g textAnchor="middle" fontWeight="900" fontFamily={serif}>
    <text x="25" y="32" fontSize="20" fill={accent}>{numbers[n-1]}</text>
    <text x="24" y="54" fontSize="23" fill={red}>萬</text>
  </g>
  if(s==='s'&&n===1)return <g>
    <path fill={green} d="M30 9q8 5 1 10l5 14-17 21 2-12-12 7 6-16Q19 26 25 28L17 14l8 3q0-8 5-8"/>
    <path fill="#15a883" d="M22 32 6 22l4 13 8 9 12-16Z"/>
    <path fill={ink} d="m33 14 10 2-10 3M21 38l-3 15h-8l7-8"/>
    <circle fill="white" cx="30" cy="13" r="2"/>
    <path fill={red} d="M14 30 5 15l17 10zM33 39l6 13-10-1z"/>
  </g>
  if(s==='p'&&n===1)return <g transform="translate(24 33)">
    {[17,13,9,5].map((r,i)=><circle key={r} r={r} fill="none" stroke={[green,ink,green,red][i]} strokeWidth="3"/>)}
    <circle r="2.5" fill={ink}/>
  </g>
  return <g>{layouts[n].map((k,i)=>{
    const x=24+(k%3-1)*(n<7?10:12),y=34+(Math.floor(k/3)-1)*14
    const c=isRed(tile)||n===5&&k===4||n===7&&i<3?red:s==='s'?green:
      (n===9?i<3?green:i<6?red:ink:i%3===0?green:n===3&&i===1?red:ink)
    return s==='p'?<g key={k}><circle cx={x} cy={y} r={n<=3?6.4:5.2} fill={c}/>
      <circle cx={x} cy={y} r="2.45" stroke="#fff9e3" strokeWidth="1.4" fill="none"/></g>:
      <path key={k} fill={c} d={'M'+(x-4)+' '+(y-6)+'h8v3h-1v6h1v3h-8v-3h1v-6h-1Z'}/>
  })}</g>
}

export function FaceArt({tile}:{tile:Face}){
  const s=tile[0],n=rank(tile)
  return <>
    <rect x="1" y="3" width="46" height="62" rx="6" fill="#beac80"/>
    <rect x="1" y="1" width="46" height="59" rx="5" fill="#fff9e8" stroke="#ebe6d3" strokeWidth="1.3"/>
    <path d="M5 51V7Q5 4 9 4H39" stroke="white" strokeWidth="2" fill="none" opacity=".93"/>
    <Pattern tile={tile}/>
    {s!=='z'&&<text x="4" y="13" fontSize="13" fontFamily="sans-serif" fontWeight="900"
      fill={isRed(tile)?red:s==='s'?green:ink}>{n}<tspan fontSize="8.5" dx="1">{isRed(tile)?'赤':suits['mps'.indexOf(s)]}</tspan></text>}
    {s==='z'&&n===5&&<text x="24" y="37" textAnchor="middle" fontSize="15" fontWeight="800" fill={ink}>白</text>}
  </>
}

export function Tile({tile,className=''}:{tile:Face;className?:string}){
  return <svg className={'mj-face '+className} role="img" aria-label={name(tile)} viewBox="0 0 48 66">
    <FaceArt tile={tile}/>
  </svg>
}
export function Faces({items}:{items:Face[]}){
  return <span className="mj-faces">{items.map((tile,i)=><Tile key={i} tile={tile}/>)}</span>
}

export function MahjongArt(){
  return <svg className="mj-art" aria-hidden="true" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">
    <path fill="#4ec4cc" d="M0 0h400v260H0z"/>
    <circle cx="86" cy="108" r="180" fill="#75ded4"/>
    <circle cx="339" cy="259" r="185" fill="#28b3bc"/>
    <path fill="#91e9db" d="m0 234 400-160v22L0 256z" opacity=".58"/>
    {[76,117,246,285,345].map((x,i)=><circle key={x} cx={x} cy={[49,207,47,173,65][i]} r={i%2?13:6} fill="white" opacity=".25"/>)}
    <ellipse cx="197" cy="202" rx="138" ry="22" fill="#145471" opacity=".28"/>
    {['s6','p5','z7'].map((tile,i)=><g key={tile} transform={'translate('+[112,275,191][i]+' '+[132,131,117][i]+') rotate('+[-21,21,-3][i]+') scale('+[2.05,2.05,2.32][i]+') translate(-24 -31)'}>
      <rect x="3" y="7" width="48" height="65" rx="7" fill="#12526c"/>
      <rect x="2" y="4" width="48" height="65" rx="7" fill="#269b9b"/>
      <rect x="2" y="3" width="47" height="63" rx="6" fill="#dfcf9e"/>
      <FaceArt tile={tile}/>
    </g>)}
    <path fill="white" d="M364 126q0 17 16 19-16 1-16 18-1-17-17-18 16-2 17-19M50 64q0 10 11 12-11 2-11 12-2-10-12-12 10-2 12-12"/>
  </svg>
}
