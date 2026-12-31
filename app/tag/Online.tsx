import {WifiOff} from 'lucide-react'
import {activeBook} from '../../lib/player/book'
import {seatKey} from '../../lib/roomResume'
import {Modal} from '../Modal'
import {usePlayer} from '../usePlayer'
import type {LiveTag} from '../roomClient'
import type {Table,Friends} from '../useFriends'
import {Arena,type GameSound} from './Arena'
import {Waiting} from './Waiting'
import {useLink} from './useLink'

type Props={initial:LiveTag;t:Table;friends:Friends;blocked:boolean;sound:GameSound}

function SaveNotice({table}:{table:Table}){
  const player=usePlayer(),book=activeBook()
  if(!player||!book)return null
  if(book.hasConflict(seatKey))return <div className="tg-connection tg-save-warning" role="alert">
    別の画面で部屋が更新されました。再読み込み後はこの席に戻れない場合があります。
  </div>
  const pending=player.sync==='retry'&&book.changed(seatKey)
  if(!pending&&!table.roomFailed)return null
  return <div className="tg-connection tg-save-warning" role="alert">
    復帰情報を保存できません。画面を閉じずに再試行してください。
    <button className="link" onClick={()=>pending?void book.flush():table.retryRoom()}>再試行</button>
  </div>
}

export function TagOnline({initial,t,friends,blocked,sound}:Props){
  const {lobby,engine,issue,offline,busy,error,ended,goHome}=useLink(initial,t.home)
  if(ended)return <Modal className="tg-ended" title="鬼ごっこ" close={t.home}>
    <p role="alert">{ended}</p>
    <button className="primary" onClick={t.home}>ホームに戻る</button>
  </Modal>
  const notice=offline?<div className="tg-connection" role="status"><WifiOff size={19}/>再接続しています…</div>:
    engine?.finish()?null:<SaveNotice table={t}/>
  if(engine)return <Arena engine={engine} generation={lobby.generation} sound={sound} blocked={blocked} close={goHome} notice={notice}
    again={initial.privateRoom?undefined:()=>{t.home();t.createTag()}}/>
  return <Waiting room={lobby} friends={friends} issue={issue} notice={notice} error={error}
    disabled={busy||offline||blocked} close={goHome}/>
}
