import type {ReactNode} from 'react'
import type {PublicView} from '../../lib/spectate/view'
import type {Outcome} from '../../lib/tableRound'

export type Playing=Exclude<PublicView,{kind:'waiting'}>
export type View<K extends Playing['kind']>=Extract<Playing,{kind:K}>

export const player=(i:number,people=Infinity)=>(i+1)+'番'+(i<people?'':' CPU')
export const outcomeText=(result:Outcome,side:(i:0|1)=>string=player)=>
  (result.winner===null?'引き分け':side(result.winner)+'の勝ち')+' ・ '+result.reason

export function MatchInfo({title,detail,over=false}:{title:string;detail?:ReactNode;over?:boolean}){
  return <div className="watch-info" data-over={over}>
    <strong role="status">{title}</strong>
    {detail&&<span>{detail}</span>}
  </div>
}

export function Seats({items,turn}:{items:ReactNode[];turn?:number}){
  return <div className="watch-seats" data-count={items.length}>
    {items.map((item,i)=><div key={i} data-turn={turn===i}>{item}</div>)}
  </div>
}
