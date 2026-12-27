import {useTableClickGuard} from './useTableClickGuard'
import {useMemo,useState} from 'react'
import {ArrowRight,BookOpen,LibraryBig,Flag,House,LockKeyhole,LoaderCircle} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {formats,wind} from '../../lib/mahjong/model'
import {undoIndex} from '../../lib/mahjong/session'
import {view,visibleGuideHand} from '../../lib/mahjong/view'
import {Notice} from '../Match'
import {Controls,Rack} from './Controls'
import {defaultNames,Felt} from './Felt'
import {Finish} from './Finish'
import type {MahjongProps} from './Setup'
import {modeName} from './useMahjong'
import {Tile} from './Tile'
import {GuideUnavailable} from './HandGuide'
import {YakuGuide} from './YakuGuide'

function PlayArea({t,available}:MahjongProps&{available:boolean}){
  const {session,live,frame,seat,curtain,thinking}=t.mj
  const [before,showBefore]=useState(false)
  const v=useMemo(()=>frame?(before?frame.before:frame.after):session?view(session.match.round,seat):live?.view,
    [session,live,frame,before,seat])
  if(!v)return null
  const solo=!!session&&session.mode!=='shared'
  const note=frame?.explanation
  const names=live?.names??defaultNames(seat,session?.people,!solo)
  if(curtain)return <section className="mj-curtain">
    {thinking?<><LoaderCircle className="spin" size={30}/><h2>CPUの手番です</h2></>:<>
      <LockKeyhole size={38}/><h2>{names[seat]}に渡してください</h2>
      <p>{wind(seat,v.dealer)}家の手番です。ほかの人から見えないようにして、手牌を開いてください。</p>
      <button className="primary" onClick={t.mj.showHand}>手牌を見る</button>
    </>}
  </section>
  if(!note&&v.result)return <Finish v={v} t={t} names={names}/>
  return <>
    <Felt v={v} names={names} highlight={note?.seat}/>
    {frame&&note?<div className="mj-controls">
      <Rack v={v} mark={before&&note.seat===seat?note.tile:undefined}/>
      <div className="mj-comment" aria-live="polite">
        <div className="mj-remark">{note.tile&&<Tile tile={note.tile}/>}
          <div><h3>{note.title}</h3><p>{note.reason}</p></div>
          {note.compare&&<button onClick={()=>showBefore(true)} aria-label="別の候補を見る"><Tile tile={note.compare}/></button>}
        </div>
        <div className="row">
          <button className="sub" onClick={()=>showBefore(!before)}>{before?'打った後へ':'打つ前へ'}</button>
          <button className="primary" onClick={()=>t.mj.next('frame')}>次へ<ArrowRight size={18}/></button>
        </div>
      </div>
    </div>:<>
      <Controls guide={available?{shown:t.panel==='mj-hand',open:()=>t.show('mj-hand'),close:()=>t.show(null)}:undefined}
        v={v} solo={solo} disabled={!!t.panel||t.busy||thinking}
        act={key=>live?void t.submitMahjong('move',key):t.mj.act(key)}
        undo={session&&undoIndex(session)>=0?()=>t.mj.next('undo'):undefined}/>
      {!v.options.length&&<div role="status" className="mj-thinking"><LoaderCircle className="spin" size={15}/>
        {v.responding?'鳴き・ロンの確認中':names[v.turn]+'の手番です'}</div>}
    </>}
  </>
}

export function MahjongTable({t}:MahjongProps){
  const {session,live,saveFailed,cpuFailed,frame}=t.mj
  const mode=session?.mode??'online'
  const format=session?.match.format??live!.format
  const level=session?.level??live!.level
  const notice=t.mj.stale?'別の画面で対局が変わったため、手牌を隠しています。':
    live&&t.offline?'接続を確認しています。復帰すると手牌も更新します。':undefined
  const ended=!!session?.match.round.result||!!live?.view?.result
  // Votes update the room, not the finished hand whose explanation is open.
  const liveRevision=live?.view?.result?[live.round,live.view.number,live.view.honba].join(':'):live?.version
  const revision=live?[live.table,live.seat,liveRevision].join('-'):
    [session?.id,session?.match.past.length,session?.match.log.steps.length,session?.frames.length].join('-')
  const hand=visibleGuideHand(t.mj,t.offline)
  useTableClickGuard()
  return <main className="mj-table" onKeyDownCapture={e=>{
    if(e.repeat&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation()}
  }}>
    <div className="mj-top">
      <div><h1>麻雀 <span>{formats[format]}</span></h1>
        <small>{live?live.invitation?'フレンド対戦':'部屋 '+live.code:modeName[mode]}{(session?.people??live?.people??4)<4?' ・ '+levelNames[level]:''}</small></div>
      <div>
        <button className="mj-minor yk-open" onClick={()=>t.show('mj-yaku')}><LibraryBig size={17}/>役一覧</button>
        <button className="mj-minor mj-rules" aria-label="遊び方" onClick={()=>t.show('mj-rules')}><BookOpen size={17}/><span>遊び方</span></button>
        {!ended&&!frame&&!t.mj.curtain&&<button className="mj-minor" disabled={t.busy} onClick={()=>t.show('mj-resign')}><Flag size={16}/>投了</button>}
        <button className="mj-minor" aria-label="麻雀からホームに戻る" disabled={t.busy} onClick={()=>{
          if(!frame&&(session?.match.done||live?.record))t.home()
          else t.show('mj-leave')
        }}><House size={18}/></button>
      </div>
    </div>
    <Notice text={t.error||(t.offline?'接続を確認しています。復帰すると自動で更新します。':'')}/>
    {t.mj.stale?<div className="mj-warning" role="alert">別の画面で中断した対局が変わりました。
      <button className="link" onClick={t.home}>ホームで確認</button></div>:saveFailed&&<div className="mj-warning">記録を保存できませんでした。<button className="link" onClick={t.mj.retry}>再試行</button></div>}
    {cpuFailed&&<div className="mj-warning">CPUの手を計算できませんでした。<button className="link" onClick={t.mj.retryCPU}>再試行</button></div>}
    {!t.mj.stale&&<PlayArea key={revision} t={t} available={!!hand}/>}
    {t.panel==='mj-hand'&&!hand&&<GuideUnavailable notice={notice} close={()=>t.show(null)}/>}
    {t.panel==='mj-yaku'&&<YakuGuide inGame hand={hand}
      notice={notice} close={()=>t.show(null)}/>}
  </main>
}
