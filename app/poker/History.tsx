import {levelNames} from '../../lib/cpu/level'
import {variants} from '../../lib/poker/model'
import type {PokerResult} from '../../lib/poker/records'
import {deltaText,outcome} from './Showdown'

export function PokerPast({r}:{r:PokerResult}){
  const cpu='CPU '+levelNames[r.level]
  const label=r.mode==='cpu'?cpu:r.bots?'オンライン・'+cpu+'（'+r.bots+'人）':'オンライン'
  return <li className="past-game poker">
    <span className={'past-mark '+(r.delta>0?'win':r.delta<0?'loss':'draw')}>{outcome(r.delta)}</span>
    <span className="df-history-label"><b>{variants[r.variant]} ・ {r.count}人</b>
      <small>{label} ・ {new Date(r.at).toLocaleString('ja-JP',{dateStyle:'short',timeStyle:'short'})}</small>
    </span>
    <strong data-gain={Math.sign(r.delta)}>{deltaText(r.delta)}</strong>
  </li>
}
