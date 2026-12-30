import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {ArrowLeft,House,RotateCcw,Trophy} from 'lucide-react'
import {standingLabel,type UnoView} from '../../lib/uno/game'

export function Summary({title,detail,view:v,names,again,menu,home,busy,waiting,children}:{
  title:string;detail:string;view:UnoView;names:string[];again?:()=>void;menu?:()=>void;home:()=>void
  busy?:boolean;waiting?:boolean;children?:ReactNode
}){
  const heading=useRef<HTMLHeadingElement>(null)
  useLayoutEffect(()=>{heading.current?.focus()},[])
  return <section className="uno-summary">
    <Trophy size={48} aria-hidden="true"/>
    <h3 tabIndex={-1} ref={heading}>{title}</h3>
    <p>{detail}</p>
    {v.standings&&<ol className="uno-standings">
      {v.standings.map((row,i)=><li key={row.seat} data-you={row.seat===v.seat}>
        <b>{standingLabel(v,row,i)}</b>
        <span>{names[row.seat]}</span>
        <small>{row.resigned?'—':row.cards+'枚（'+row.points+'点）'}</small>
        <strong>{v.scores[row.seat]>0?'+'+v.scores[row.seat]+'点':''}</strong>
      </li>)}
    </ol>}
    {children}
    {again&&<button type="button" className="primary" disabled={busy||waiting} onClick={again}>
      <RotateCcw size={18}/>{waiting?'相手の返事を待っています':'もう一度'}
    </button>}
    <div className="mm-links">
      {menu&&<button type="button" className="link" onClick={menu}><ArrowLeft size={18}/>ゲームを選ぶ</button>}
      <button type="button" className="link" disabled={busy} onClick={home}><House size={18}/>ホーム</button>
    </div>
  </section>
}
