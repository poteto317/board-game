import {activeBook} from '../../lib/player/book'
import {seatKey} from '../../lib/roomResume'
import {usePlayer} from '../usePlayer'

// A successful room response does not confirm that the member's separate
// resume entry has synced. Subscribe even when no card or vote changes.
export function SeatNotice({failed=false,menu=false}:{failed?:boolean;menu?:boolean}){
  const player=usePlayer(),book=activeBook()
  if(!player||!book)return menu?<p>ゲストはこのページを閉じると戻れません。</p>:null
  const conflict=book.hasConflict(seatKey)
  const pending=book.changed(seatKey)
  const retry=pending&&player.sync==='retry'
  if(!conflict&&!retry&&!failed)return menu?
    <p>{pending?'復帰先を保存中です。':'ホームから試合に戻れます。'}</p>:null
  return <div className="sp-seat-notice" role="alert">
    <span>{conflict?'別の画面で復帰先が変わりました。この部屋に戻れないことがあります。':
      '復帰先を保存できません。画面を閉じる前に通信を確認してください。'}</span>
    {!conflict&&retry&&<button onClick={()=>{if(book.changed(seatKey))void book.flush()}}>再試行</button>}
  </div>
}
