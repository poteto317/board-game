import {levelNames} from '../../lib/cpu/level'
import {actors,courses} from '../../lib/tag/catalog'
import type {TagResult} from '../../lib/tag/records'

export function TagPast({r}:{r:TagResult}){
  const time=new Date(r.at)
  return <li className="past-game tag">
    <span className={'past-mark '+(r.won?'win':'loss')}>{r.won?'勝ち':'負け'}</span>
    <div className="past-info">
      <div><b>鬼ごっこ</b><span className={'past-level '+r.level}>{r.level==='online'?'オンライン':levelNames[r.level]}</span></div>
      <small>{courses[r.course].name}・{actors[r.actor].name}<br/>{r.players}人・{r.seconds}秒・タッチ{r.tags}回</small>
    </div>
    <time dateTime={time.toISOString()}>{time.toLocaleDateString('ja-JP')}
      <span>{time.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})}</span>
    </time>
  </li>
}
