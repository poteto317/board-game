import {sideName,type Position,type Side} from '../../lib/game'
import {Board} from '../ReviewBoard'
import {MatchInfo,Seats,outcomeText,type Playing} from './MatchInfo'
import {Daifugo,Mahjong,Memory,Poker,Speed} from './Cards'
import {Hockey,Tag} from './Realtime'
import {Billiards,Bowling} from './Sports'

function Classic({pos}:{pos:Position}){
  const {kind,turn,ply,outcome,cells,go}=pos
  const name=(side:Side)=>sideName(kind,side)
  const label=outcome?outcomeText(outcome,name):go?.review?'地の確認':name(turn)+'の手番'
  return <>
    <MatchInfo title={label} over={!!outcome} detail={ply+'手'}/>
    <div className={'watch-classic '+kind} inert><Board pos={pos} reverse={false}/></div>
    <Seats turn={outcome||go?.review?undefined:turn} items={([0,1] as const).map(side=>{
      const color=kind==='chess'?side===0?'w':'b':side===0?'b':'w'
      const number=cells.filter(c=>c.startsWith(color)).length
      const count=go?'アゲハマ '+go.captures[side]:number+(kind==='chess'||kind==='shogi'?'駒':'石')
      return <><b><i className={'watch-disc '+color}/>{name(side)}</b><span>{count}</span></>
    })}/>
  </>
}

export function PublicBoard({view}:{view:Playing}){
  switch(view.kind){
    case 'mahjong':return <Mahjong v={view}/>
    case 'daifugo':return <Daifugo v={view}/>
    case 'poker':return <Poker v={view}/>
    case 'memory':return <Memory v={view}/>
    case 'speed':return <Speed v={view}/>
    case 'billiards':return <Billiards v={view}/>
    case 'bowling':return <Bowling v={view}/>
    case 'hockey':return <Hockey v={view}/>
    case 'tag':return <Tag v={view}/>
    default:return <Classic pos={view.board}/>
  }
}
