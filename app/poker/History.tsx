import {useMemo,useState} from 'react'
import {CirclePlay,Puzzle,ScanSearch} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {variants} from '../../lib/poker/model'
import type {Replay} from '../../lib/poker/replay'
import {readReplay,replaySummary,storedReplay,type PokerResult} from '../../lib/poker/records'
import {sameResult} from '../../lib/poker/result'
import {HandDrill} from './Drill'
import {ReplayDialog,type ReplayMode} from './Replay'
import {deltaText,outcome} from './Showdown'

export function PokerPast({r}:{r:PokerResult}){
  const value=storedReplay(r.id)
  // Validate only rows displayed in the current page. Keep a full set of
  // frames only for the hand being viewed, even if the live table polls.
  const recorded=useMemo(()=>replaySummary(value),[value])
  const ready=recorded&&sameResult(recorded,r)
  const [practice,show]=useState(false)
  const [selected,open]=useState<{game:Replay;mode:ReplayMode}|null>()
  function choose(mode:ReplayMode){
    const game=readReplay(r)
    open(game?{game,mode}:null)
  }
  const cpu='CPU '+levelNames[r.level]
  const label=r.mode==='cpu'?cpu:r.bots?'オンライン・'+cpu+'（'+r.bots+'人）':'オンライン'
  return <li className="past-game poker">
    <span className={'past-mark '+(r.delta>0?'win':r.delta<0?'loss':'draw')}>{outcome(r.delta)}</span>
    <span className="df-history-label"><b>{variants[r.variant]} ・ {r.count}人</b>
      <small>{label} ・ {new Date(r.at).toLocaleString('ja-JP',{dateStyle:'short',timeStyle:'short'})}</small>
    </span>
    <strong data-gain={Math.sign(r.delta)}>{deltaText(r.delta)}</strong>
    {ready&&selected!==null?<div className="pk-history-tools">
      <button onClick={()=>choose('steps')}><CirclePlay size={17}/>再生</button>
      <button onClick={()=>show(true)}><Puzzle size={17}/>次の一手</button>
      <button onClick={()=>choose('review')}><ScanSearch size={17}/>CPU分析</button>
    </div>:<small className="pk-legacy">成績のみ ・ {value?'手順を読み込めません':'再生用の記録がありません'}</small>}
    {ready&&practice&&<HandDrill record={recorded} close={()=>show(false)}/>}
    {ready&&selected&&<ReplayDialog {...selected} record={r} close={()=>open(undefined)}/>}
  </li>
}
