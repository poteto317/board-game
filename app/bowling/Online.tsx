import {useState} from 'react'
import {tableVotePending} from '../../lib/roomResume'
import {resultFor} from '../../lib/bowling/records'
import {activeBook} from '../../lib/player/book'
import type {GameSound} from '../hockey/useRink'
import type {LiveBowling} from '../roomClient'
import type {Table} from '../useFriends'
import {SeatNotice} from '../SeatNotice'
import {Arena,Summary,type Overlay} from './Arena'
import {RecordStatus} from './RecordStatus'
import {Scorecard} from './Scorecard'
import {usePlayback} from './usePlayback'

type Props={room:LiveBowling;t:Table;sound:GameSound;blocked:boolean}
export function BowlingOnline({room,t,sound,blocked}:Props){
  const [overlay,setOverlay]=useState<{dialog:Overlay;version:number}|null>(null)
  const {board,seat,opponent,game,version,finished,last}=room
  const {outcome}=game
  const waiting=tableVotePending(room)
  // This component mounts once per table and round. A guest returning to
  // a pending vote may wait for the next game, not reopen the last score.
  const [returning]=useState(()=>!activeBook()&&waiting)
  const {busy,offline,roomFailed}=t
  const rival=opponent?.name??'相手'
  const names=seat===0?['あなた',rival]:[rival,'あなた']
  const title=outcome?.winner===null?'引き分け':outcome?.winner===seat?'あなたの勝ち！':'相手の勝ち'
  const dialog=overlay&&(overlay.dialog==='help'||!outcome&&(overlay.dialog!=='resign'||overlay.version===version))?overlay.dialog:null
  const show=(dialog:Overlay)=>setOverlay(dialog?{dialog,version}:null)
  // The match keeps running behind dialogs, but its replay waits to be seen.
  const {visible,recent,frame,playing}=usePlayback(board,last,blocked||!!dialog,sound)
  const locked=busy||blocked||offline||!!dialog||!!outcome||board.turn!==seat
  const notice=offline?'再接続しています…':t.error
  return <Arena game={visible} recent={recent} frame={frame} playing={playing} mark={last?.mark??null} knocked={last?.knocked} names={names} seat={seat}
    subtitle={'オンライン ・ '+room.round+'戦目'}
    locked={locked} sound={sound} busy={busy} online dialog={dialog} show={show} leave={t.home}
    resign={()=>{show(null);void t.submitBowling('resign')}}
    exitNotice={<SeatNotice menu failed={roomFailed}/>}
    notice={<>
      {notice&&<div className="mm-alert" role="alert">{notice}</div>}
      {dialog!=='exit'&&<SeatNotice failed={roomFailed&&(!outcome||waiting)}/>}
    </>}
    throwBall={shot=>{if(!locked&&!playing)void t.submitBowling('move',shot)}}>
    {returning?<div className="mm-finish"><section className="mm-summary">
      <h3>再戦の返事を待っています</h3>
      <button className="link" onClick={t.home}>ホームに戻る</button>
    </section></div>:outcome&&<Summary title={title} home={t.home} busy={busy}
      detail={outcome.reason==='投了'?(outcome.winner===seat?'相手':'あなた')+'が投了しました':'10フレーム終了'}
      card={<Scorecard rolls={board.rolls} names={names} turn={board.turn} over/>}
      again={()=>void t.submitBowling('rematch')} waiting={waiting}>
      {finished&&<RecordStatus row={resultFor(board,seat,'online',finished,outcome)}/>}
      {room.votes.includes(seat===0?1:0)&&<p>相手が再戦を希望しています。</p>}
    </Summary>}
  </Arena>
}
