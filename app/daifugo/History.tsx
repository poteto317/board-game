import {useState} from 'react'
import {SlidersHorizontal} from 'lucide-react'
import type {DaifugoResult} from '../../lib/daifugo/records'
import {levelNames,type Level} from '../../lib/cpu/level'
import {titleOf} from '../../lib/daifugo/ranks'
import {presetTitle} from '../../lib/daifugo/rules'
import {RuleBook} from './Rules'

export function cardSummary(rows:DaifugoResult[],level?:Level){
  const all=rows.filter(r=>!level||r.level===level)
  const played=all.length,wins=all.filter(r=>r.place===1).length
  return {played,wins,draws:0,losses:played-wins,rate:played?wins/played:null}
}
export function CardPast({r}:{r:DaifugoResult}){
  const [show,open]=useState(false)
  const won=r.place===1
  return <li className="past-game daifugo">
    <span className={'past-mark '+(won?'win':'loss')}>{r.quit?'投了':r.place+'位'}</span>
    <span className="df-history-label"><b>大富豪 ・ {r.count}人</b>
      <small>{r.mode==='cpu'?levelNames[r.level]:'オンライン'} ・ {r.place&&titleOf(r.count,r.place-1)} {new Date(r.at).toLocaleDateString('ja-JP')}</small>
    </span>
    <button className="df-tag" onClick={()=>open(true)}><SlidersHorizontal size={15}/>{presetTitle(r.rules)}・{r.rules.length}</button>
    {show&&<RuleBook rules={r.rules} close={()=>open(false)}/>}
  </li>
}
