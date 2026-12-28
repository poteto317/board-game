import {Check} from 'lucide-react'
import {titles,games,type Kind} from '../lib/game'
import {Art} from './Pieces'
import {DailyBadge,MahjongBadge} from './DailyStatus'

type Props={mahjong:()=>void;poker?:()=>void;kind:Kind|'poker';choose:(kind:Kind)=>void;date?:string}
export function StudyGames({kind,choose,date,mahjong,poker}:Props){
  return (
    <div className="result-games" role="group" aria-label="練習するゲーム">
      {games.map(k=><button key={k} className={'result-game '+k} aria-label={titles[k]}
        aria-pressed={kind===k} onClick={()=>choose(k)}>
        <Art kind={k}/><b>{titles[k]}</b>
        {date&&<DailyBadge kind={k} date={date}/>}
        {kind===k&&<span className="result-tick"><Check size={13} strokeWidth={3}/></span>}
      </button>)}
      <button className="result-game mahjong" aria-label="麻雀" aria-pressed={false} onClick={mahjong}>
        <Art kind="mahjong"/><b>麻雀</b>{date&&<MahjongBadge date={date}/>}
      </button>
      {poker&&<button className="result-game poker" aria-label="ポーカー" aria-pressed={kind==='poker'} onClick={poker}>
        <Art kind="poker"/><b>ポーカー</b>
        {kind==='poker'&&<span className="result-tick"><Check size={13} strokeWidth={3}/></span>}
      </button>}
    </div>
  )
}
