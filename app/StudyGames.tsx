import {Check} from 'lucide-react'
import {titles,games,type Kind} from '../lib/game'
import {Art} from './Pieces'
import {DailyBadge,MahjongBadge} from './DailyStatus'

export function StudyGames({kind,choose,date,mahjong}:{mahjong:()=>void;kind:Kind;choose:(kind:Kind)=>void;date?:string}){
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
    </div>
  )
}
