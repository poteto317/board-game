import {ArrowRight} from 'lucide-react'
import {distanceText,widthText} from '../../lib/mahjong/advice'
import type {Seat} from '../../lib/mahjong/model'
import type {MahjongRecord} from '../../lib/mahjong/session'
import {recordSeat} from '../../lib/mahjong/storage'
import {scan,type Problem} from '../../lib/mahjong/study'
import {name,type Tile} from '../../lib/mahjong/tiles'
import {Faces,Tile as Face} from './Tile'

export function reviewLog(row:MahjongRecord,part:number,seat:Seat=recordSeat(row)){
  try{return scan(row.logs[part],seat,row.id+'-'+part,row.at,row.anchor)}
  catch{return undefined}
}
export function Comparison({p,choice}:{p:Problem;choice?:Tile}){
  const selected=choice??p.played,to=p.best.option.tile!
  const guard=p.topic==='guard'
  const reason=guard?'リーチした相手がすでに切った現物です。その相手にはロンされません。':
    name(to)+'を切ると'+distanceText(p.best.distance)+'。'+widthText(p.best)
  return <div className="mj-compare">
    <div>{selected&&selected!==to&&<><span><Face tile={selected}/>{choice?'選んだ牌':'実戦'}</span><ArrowRight size={18}/></>}
      <span><Face tile={to}/>おすすめ</span></div>
    <div>{!choice&&p.actual&&!guard&&<>実戦では{distanceText(p.actual.distance)}。{widthText(p.actual)}</>}{reason}</div>
    {guard?null:!!p.best.improving.length&&<div className="mj-waits">{p.best.distance?'進む牌':'待ち牌'}<Faces items={p.best.improving}/></div>}
    {p.answers.length>1&&<div className="mj-waits">ほかの正解<Faces items={p.answers.filter(t=>t!==to)}/></div>}
  </div>
}
