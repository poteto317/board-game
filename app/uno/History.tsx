import {levelNames} from '../../lib/cpu/level'
import type {UnoResult} from '../../lib/uno/records'

export function UnoPast({r}:{r:UnoResult}){
  const time=new Date(r.at)
  const mark=r.quit?'投了':r.result==='draw'?'引分':r.place+'位'
  const cls=r.result==='win'?'win':r.result==='draw'?'draw':'loss'
  return <li className="past-game uno">
    <span className={'past-mark '+cls}>{mark}</span>
    <div className="past-info">
      <div><b>UNO ・ {r.count}人</b><span className={'past-level '+(r.mode==='cpu'?r.level:'online')}>{r.mode==='cpu'?levelNames[r.level]:'オンライン'}</span></div>
      <small>{r.quit?'途中投了':r.result==='draw'?'全員パス引き分け':r.score>0?'獲得 '+r.score+'点':'順位 '+r.place+'位'}</small>
    </div>
    <time dateTime={time.toISOString()}>{time.toLocaleDateString('ja-JP')}
      <span>{time.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})}</span>
    </time>
  </li>
}
