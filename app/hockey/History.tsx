import {useCallback,useEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {ChartNoAxesCombined,Clapperboard,Play} from 'lucide-react'
import {Modal} from '../Modal'
import {Replay} from './Replay'
import {filmPrefix,parseFilm,remoteFilm} from '../../lib/hockey/archive'
import {fetchHockeyFilm,PlayerError} from '../../lib/player/client'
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

type Request='replay'|'analysis'
type View={r:HockeyResult;mode:Request;close:()=>void}
function Viewer({r,mode,close,retry}:View&{retry:()=>void}){
  const [book]=useState(()=>activeBook())
  const owner=usePlayer()
  const [result]=useState(r)
  const [source]=useState(()=>book?.read(filmPrefix+result.id)??null)
  const [content,show]=useState(()=>source===remoteFilm?'loading' as const:parseFilm(source,result))
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(source!==remoteFilm||!book)return
    let live=true
    const current=()=>live&&activeBook()===book&&book.state.sync!=='expired'
    fetchHockeyFilm(book.state.profile.tag,result.id).then(raw=>{
      if(current())show(parseFilm(raw,result))
    }).catch(error=>{
      if(!current())return
      if(error instanceof PlayerError&&(error.status===401||error.status===403))book.close()
      else fail(true)
    })
    return ()=>{live=false}
  },[book,result,source])
  if(!owner||owner.sync==='expired'||book!==activeBook())return null
  return createPortal(<Modal className="hk-replay" close={close} title="エアホッケーのリプレイ" icon={<Clapperboard size={22}/>}>
    {failed?<div className="hk-read" role="alert">リプレイを取得できませんでした。<button className="sub" onClick={retry}>再試行</button></div>:
      content==='loading'?<p className="hk-read" role="status">リプレイを読み込み中…</p>:
      !content?<p className="hk-read" role="status">この試合は記録が不足しているため再生できません。</p>:
      <Replay film={content} analysis={mode==='analysis'} opponent={result.level==='online'?'相手':'CPU'}/>}
  </Modal>,document.body)
}

export function HockeyPast({r}:{r:HockeyResult}){
  const [mode,open]=useState<Request>()
  const [attempt,retry]=useState(0)
  const available=hockeySaved(r.id).film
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
    {available?<div className="hk-past-tools">
      <button onClick={()=>open('replay')}><Play size={16}/>リプレイ</button>
      <button onClick={()=>open('analysis')}><ChartNoAxesCombined size={17}/>動きの分析</button>
    </div>:<small className="hk-legacy">リプレイなし</small>}
    {mode&&<Viewer key={attempt} r={r} mode={mode} close={()=>open(undefined)} retry={()=>retry(n=>n+1)}/>}
  </li>
}
