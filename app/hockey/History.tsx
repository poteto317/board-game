import {useCallback,useState} from 'react'
import {filmPrefix} from '../../lib/hockey/archive'
import {levelNames} from '../../lib/cpu/level'
import type {Match} from '../../lib/hockey/match'
import {hockeyPrefix,saveHockey,hockeySaved,type HockeyResult} from '../../lib/hockey/records'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'
import {usePlayer} from '../usePlayer'

// The final whistle is a game event. Rendering the score or reopening a
// dialog must never enqueue another copy of a completed match.
export function useHockeyResult(){
  const [id,identify]=useState<string|null>()
  const [owner]=useState(()=>activeBook())
  const finish=useCallback(({mode,score:[blue,red]}:Match,data?:string)=>{
    if(mode==='lesson'||mode==='duo'||!owner||owner!==activeBook()||owner.state.sync==='expired')return
    const id=newResultId()
    identify(saveHockey({id,at:Date.now(),level:mode,blue,red},data)?id:null)
  },[owner])
  return {id,finish}
}

export function HockeySave({id,fetching=false}:{id:string|null;fetching?:boolean}){
  const owner=usePlayer()
  const saved=id&&hockeySaved(id)
  const book=activeBook()
  const error=!saved||!owner||owner.sync==='expired'||!saved.score
  const text=error?'この試合の結果を保存できませんでした。':
    book?.changed(hockeyPrefix+id)?(owner.sync==='retry'?'保存待ちです。接続を確認し、画面を閉じずにお待ちください。':'成績を保存中…'):
    fetching?'成績を保存しました。リプレイを取得中…':
    book?.changed(filmPrefix+id)?(owner.sync==='retry'?'成績を保存しました。リプレイは保存待ちです。':'成績を保存しました。リプレイを保存中…'):
    saved.film?'成績とリプレイを保存しました':'成績を保存しました。リプレイは保存できませんでした。'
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
