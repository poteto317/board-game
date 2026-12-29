import {useEffect,useState} from 'react'
import type {Contact} from '../../lib/friends/types'
import {Person} from '../FriendControls'
import {Modal} from '../Modal'
import type {LiveTag} from '../roomClient'
import {tagCandidates} from '../useFriends'

type Props={
  tag:string;room:LiveTag;disabled:boolean;send:(id:string)=>void;close:()=>void
}
type Result={version:number;waiting:number;items?:Contact[]}

export function Invite({tag,room,disabled,send,close}:Props){
  const {code,table,version,waiting}=room
  const full=waiting+room.roster.length>=4
  const [result,set]=useState<Result>()
  const [retry,refresh]=useState(0)
  // Joins and departures change the revision. A pending invitation can
  // expire just by the clock advancing, without a write to the room.
  useEffect(()=>{
    if(full)return
    let active=true
    tagCandidates(tag,code,table).then(items=>{
      if(active)set({version,waiting,items})
    }).catch(()=>{if(active)set({version,waiting})})
    return ()=>{active=false}
  },[tag,code,table,version,waiting,full,retry])
  return <Modal className="tg-invite" title="フレンドを招待" close={close}>
    {full?<p>空きがありません。</p>:result?.version!==version||result.waiting!==waiting?<p>一覧を確認中…</p>:
      !result.items?<button className="sub" onClick={()=>{set(undefined);refresh(n=>n+1)}}>再読み込み</button>:
      !result.items.length?<p>今招待できるフレンドはいません。</p>:
      <><p>招待の有効時間は10分です。返事が届くまで1人分の空きを確保します。</p>
        {result.items.map(c=><div key={c.id} className="tg-person"><Person player={c.player}/>
          <button className="sub tg-invite-friend" disabled={disabled} onClick={()=>send(c.id)}>招待</button>
        </div>)}
      </>}
  </Modal>
}
