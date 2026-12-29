import {useCallback,useState} from 'react'
import {levelNames} from '../../lib/cpu/level'
import type {Match} from '../../lib/hockey/match'
import {saveHockey,hockeyPrefix,type HockeyResult} from '../../lib/hockey/records'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'
import {usePlayer} from '../usePlayer'

// The final whistle is a game event. Rendering the score or reopening a
// dialog must never enqueue another copy of a completed match.
export function useHockeyResult(){
  const [id,identify]=useState<string|null>()
  const finish=useCallback(({mode,score:[blue,red]}:Match)=>{
    if(mode==='lesson'||mode==='duo'||!activeBook())return
    const id=newResultId()
    identify(saveHockey({id,at:Date.now(),level:mode,blue,red})?id:null)
  },[])
  return {id,finish}
}

export function HockeySave({id}:{id:string|null}){
  const owner=usePlayer()
  const key=hockeyPrefix+id
  const book=activeBook()
  const error=!id||!owner||owner.sync==='expired'||!book?.read(key)||book.hasConflict(key)
  const text=error?'この試合の結果を保存できませんでした。':
    owner.sync==='retry'?'保存待ちです。接続を確認し、画面を閉じずにお待ちください。':
    owner.sync==='saving'?'成績を保存中…':'成績を保存しました'
  return <small className="hk-save" role="status">{text}</small>
}

export function HockeyPast({r}:{r:HockeyResult}){
  const win=r.blue>r.red
  const time=new Date(r.at)
  return <li className="past-game hockey">
    <span className={'past-mark '+(win?'win':'loss')}>{win?'勝ち':'負け'}</span>
    <div className="past-info">
      <div><b>エアホッケー</b><span className={'past-level '+r.level}>{r.level==='online'?'オンライン':levelNames[r.level]}</span></div>
      <small>あなた {r.blue} 対 {r.red} {r.level==='online'?'相手':'CPU'}</small>
    </div>
    <time dateTime={time.toISOString()}>{time.toLocaleDateString('ja-JP')}
      <span>{time.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})}</span>
    </time>
  </li>
}
