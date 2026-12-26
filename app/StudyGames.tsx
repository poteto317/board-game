import {Check} from 'lucide-react'
import {titles,games,type Kind} from '../lib/game'
import {Art} from './Pieces'

export function StudyGames({kind,choose}:{kind:Kind;choose:(kind:Kind)=>void}){
  return (
    <div className="result-games" role="group" aria-label="練習するゲーム">
      {games.map(k=><button key={k} className={'result-game '+k} aria-label={titles[k]}
        aria-pressed={kind===k} onClick={()=>choose(k)}>
        <Art kind={k}/><b>{titles[k]}</b>
        {kind===k&&<span className="result-tick"><Check size={13} strokeWidth={3}/></span>}
      </button>)}
    </div>
  )
}
