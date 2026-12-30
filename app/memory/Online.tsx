import {useState} from 'react'
import {memoryVotePending} from '../../lib/roomResume'
import {memoryPrefix} from '../../lib/memory/result'
import {activeBook} from '../../lib/player/book'
import type {GameSound} from '../hockey/useRink'
import type {LiveMemory} from '../roomClient'
import type {Table} from '../useFriends'
import {usePlayer} from '../usePlayer'
import {SeatNotice} from '../SeatNotice'
import {Arena,Summary,type Overlay} from './Arena'

type Props={room:LiveMemory;t:Table;sound:GameSound;blocked:boolean}
export function MemoryOnline({room,t,sound,blocked}:Props){
  const [overlay,setOverlay]=useState<{dialog:Overlay;version:number}|null>(null)
  const {board,seat,opponent,game,version,finished}=room
  const {outcome}=game
  const player=usePlayer()
  const key=finished?memoryPrefix+finished.id:undefined
  const book=activeBook()
  const saved=!!key&&book?.read(key)&&!book.hasConflict(key)&&!book.changed(key)
  const waiting=memoryVotePending(room)
  // This component mounts once per table and round. A guest returning to
  // a pending vote may wait for the next deal, not reopen the last score.
  const [returning]=useState(()=>!book&&waiting)
  const {busy,offline,roomFailed}=t
  const rival=opponent?.name??'相手'
  const names=seat===0?['あなた',rival]:[rival,'あなた']
  const title=outcome?.winner===null?'引き分け':outcome?.winner===seat?'あなたの勝ち！':'相手の勝ち'
  const dialog=overlay&&(overlay.dialog==='help'||!outcome&&(overlay.dialog!=='resign'||overlay.version===version))?overlay.dialog:null
  const show=(dialog:Overlay)=>setOverlay(dialog?{dialog,version}:null)
  const locked=busy||blocked||offline||!!dialog||!!outcome||board.turn!==seat||board.open.length===2
  const saveFailed=(outcome&&!waiting&&roomFailed)||(key&&book?.hasConflict(key))
  const notice=saveFailed?<div className="mm-alert" role="alert">
    保存できませんでした。<button className="link" onClick={t.retryRoom}>再試行</button>
  </div>:offline||t.error?<div className="mm-alert" role="alert">{offline?'再接続しています…':t.error}</div>:null
  return <Arena board={board} names={names} seat={seat} subtitle={'オンライン ・ '+room.round+'戦目'}
    locked={locked} sound={sound} busy={busy} online dialog={dialog} show={show} leave={t.home}
    resign={()=>{show(null);void t.submitMemory('resign')}}
    exitNotice={<SeatNotice menu failed={roomFailed}/>}
    notice={<>{notice}{(!outcome||waiting)&&dialog!=='exit'&&<SeatNotice failed={roomFailed}/>}</>}
    select={i=>{if(!locked)void t.submitMemory('move',i)}}>
    {returning?<div className="mm-finish"><section className="mm-summary">
      <h3>再戦の返事を待っています</h3>
      <button className="link" onClick={t.home}>ホームに戻る</button>
    </section></div>:outcome&&<Summary title={title} board={board} names={names} home={t.home} busy={busy}
      detail={outcome.reason==='投了'?(outcome.winner===seat?'相手':'あなた')+'が投了しました':'24枚 ・ 12組'}
      again={()=>void t.submitMemory('rematch')} waiting={waiting}>
      {player&&<p role="status">{saved?'対戦成績を保存しました':player.sync==='retry'?
        <>保存を待っています。<button className="link" onClick={()=>void book?.flush()}>再試行</button></>:'対戦成績を保存中…'}</p>}
      {room.votes.includes(seat===0?1:0)&&<p>相手が再戦を希望しています。</p>}
    </Summary>}
  </Arena>
}
