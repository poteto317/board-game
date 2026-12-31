import {Check,DoorOpen,LockKeyhole,Play,QrCode,UserPlus,UsersRound} from 'lucide-react'
import {useState,type ReactNode} from 'react'
import {actors} from '../../lib/tag/catalog'
import {Person} from '../FriendControls'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import {RoomLinks} from '../Share'
import type {LiveTag} from '../roomClient'
import type {Friends} from '../useFriends'
import {ActorArt} from './Art'
import {Invite} from './Invite'
import {Characters,Courses,Duration} from './Fields'
import type {LobbyAction} from './channel'
import {colors} from './draw'

type Props={
  room:LiveTag;friends:Friends;issue:(action:LobbyAction)=>void;notice:ReactNode
  disabled:boolean;error:string;close:()=>void
}
function Seats({room}:{room:LiveTag}){
  return <div className="tg-seats">
    {room.roster.map((p,i)=><div key={i} className="tg-seat">
      <i style={{background:colors[i]}}>{i+1}</i>
      <ActorArt id={p.actor}/>
      <div><bdi>{room.seat===i?'あなた':p.name}</bdi><small>{actors[p.actor].name}</small></div>
      <span data-ready={p.ready}>{i===0?'主催者':p.ready?<><Check size={15}/>準備OK</>:'選択中'}</span>
    </div>)}
  </div>
}

export function Waiting({room,friends,issue,notice,error,disabled,close}:Props){
  const [panel,show]=useState<'share'|'friends'|'leave'|null>(null)
  const {seat,roster,options,waiting,pending,privateRoom}=room
  const host=seat===0,me=roster[seat],full=waiting+roster.length>=4
  const prompt=waiting?'招待の返事を待っています':roster.length<2?'あと1人で遊べます':
    roster.slice(1).some(p=>!p.ready)?'全員の準備を待っています':''
  const dismiss=()=>show(null)
  const leave=host?'部屋を閉じる':'退出する'
  return <Modal className="tg-wait" title="鬼ごっこ・待機室" close={close} action={<AudienceButton generation={room.generation}/>}>
    <div className="tg-fields">
      <section>
        {privateRoom?<h3><LockKeyhole size={17}/>招待した人だけの部屋</h3>:
          <div className="tg-code">
            <div><small>部屋番号</small><b className="room-code">{room.code}</b></div>
            <button className="sub tg-share" onClick={()=>show('share')}><QrCode size={19}/>共有・QR</button>
          </div>}
        <div className="tg-members"><h3><UsersRound size={18}/>参加者 {roster.length} / 4</h3>
          {host&&friends.profile&&!full&&<button className="link tg-add" disabled={disabled}
            onClick={()=>show('friends')}><UserPlus size={17}/>フレンドを招待</button>}
        </div>
        <Seats room={room}/>
        {pending.map(o=><div key={o.id} className="tg-person tg-pending">
          <Person player={o.to}/>
          <span>招待中</span><button className="link" disabled={disabled} onClick={()=>issue({type:'cancel',inviteId:o.id})}>取消</button>
        </div>)}
        {!host&&waiting>0&&<small>ほかに{waiting}人を招待中</small>}
      </section>
      <Characters actor={me.actor} choose={actor=>issue({type:'actor',actor})} disabled={disabled}/>
      <Courses options={options} disabled={disabled} change={host?o=>issue({type:'options',...o}):undefined}/>
      {host&&<Duration options={options} disabled={disabled} change={o=>issue({type:'options',...o})}/>}
      <small>{host?'マップや時間を変えると、全員の準備が解除されます。':'キャラを変えると、もう一度準備が必要です。'}<br/>
        右上の × でホームに戻り、あとで再入室できます。{!friends.profile&&'ゲストはこのページを閉じると戻れません。'}</small>
    </div>
    <div className="tg-bottom">
      {notice}
      {error&&<p role="alert" className="error">{error}</p>}
      <p role="status">{host?prompt||'準備ができました！':me.ready?'主催者のスタートを待っています':'キャラとマップを確認して準備しよう'}</p>
      <div className="tg-actions">
        <button className="link tg-leave" disabled={disabled} onClick={()=>show('leave')}><DoorOpen size={18}/>{host?'閉鎖':'退出'}</button>
        {host?<button className="primary tg-start" disabled={disabled||!!prompt} onClick={()=>issue({type:'start'})}>
          <Play fill="currentColor" size={18}/>試合開始
        </button>:<button className="primary tg-ready" disabled={disabled} aria-pressed={me.ready}
          onClick={()=>issue({type:'ready',ready:!me.ready})}><Check size={19}/>{me.ready?'準備を取り消す':'準備完了'}</button>}
      </div>
    </div>
    {panel==='share'&&!privateRoom&&<Modal className="tg-links" title="部屋を共有" close={dismiss}>
      <RoomLinks code={room.code} title="鬼ごっこ"/>
    </Modal>}
    {panel==='friends'&&friends.profile&&<Invite tag={friends.profile.tag} room={room} disabled={disabled} close={dismiss}
      send={friendId=>{dismiss();issue({type:'invite',friendId})}}/>}
    {panel==='leave'&&<Modal className="tg-confirm" title={host?'部屋を閉じますか？':'退出しますか？'} close={dismiss}>
      <p>{host?'全員が退出し、招待も無効になります。':'あなたの席がなくなります。'}席を残すには待機室の × でホームに戻ってください。</p>
      <div className="row"><button className="sub" onClick={dismiss}>戻る</button>
        <button className="danger" disabled={disabled} onClick={()=>{dismiss();issue({type:host?'close':'leave'})}}>{leave}</button>
      </div>
    </Modal>}
  </Modal>
}
