import {createContext,useContext,useLayoutEffect,useState} from 'react'
import {createPortal} from 'react-dom'
import {Check,Copy,Eye,EyeOff,Hourglass,LockKeyhole} from 'lucide-react'
import type {Settings} from '../../lib/spectate/policy'
import {spectatorLink} from './link'
import {Modal} from '../Modal'
import {useSettings,type Seat} from './useSettings'

export const AudienceContext=createContext<{room:Seat|null;block:(opened:boolean)=>void}|null>(null)

export function AudienceButton({generation}:{generation?:string}){
  const scope=useContext(AudienceContext)
  if(!scope?.room)return null
  const room=scope.room
  const controller=generation??room.generation
  return <Controls key={[room.code,room.table??room.watchId,controller].join('/')}
    room={{...room,generation:controller}} block={scope.block}/>
}

function label(s?:Settings){
  if(!s)return '観戦 未確認'
  if(s.phase==='on')return '観戦 ON'
  if(s.phase==='pending')return s.host||s.answered?'同意待ち':'観戦の確認'
  if(s.phase==='declined'&&s.host)return '観戦 見送り'
  return '観戦 OFF'
}

function Share({access}:{access:string}){
  const [status,set]=useState('')
  const url=spectatorLink(access)
  async function copy(){
    try{await navigator.clipboard.writeText(url);set('コピーしました')}
    catch{set('上のリンクを選択してコピーしてください。')}
  }
  return <div className="audience-share">
    <input readOnly aria-label="観戦リンク" value={url} onFocus={e=>e.target.select()}/>
    <button className="primary" onClick={copy}><Copy size={18}/>観戦リンクをコピー</button>
    {status&&<small role="status">{status}</small>}
  </div>
}

type Controller=ReturnType<typeof useSettings>
function Choices({state:s,controller:{choose,busy}}:{state:Settings;controller:Controller}){
  const on=s.phase==='on',pending=s.phase==='pending',answer=pending&&!s.host&&!s.answered
  const heading=answer?'観戦を許可しますか？':on?'観戦を許可しています':pending?'全員の同意を待っています':
    s.phase==='declined'?'観戦を見送りました':'観戦はOFFです'
  return <>
    <section className="audience-info" data-on={on}>
      <div className="audience-symbol">{on?<Eye/>:pending?<Hourglass/>:<EyeOff/>}</div>
      <h3 role="status">{heading}</h3>
      {pending?<p>{s.answered&&'同意しました。'}同意状況　<b>{s.approved} / {s.total}人</b></p>:
        !on&&s.host&&s.started&&s.total>0?<p>対戦開始後は、相手全員の同意が必要です。</p>:
        !on&&!s.host?<p>部屋を作った人が観戦を設定できます。</p>:null}
    </section>
    <div className="audience-scope">
      <LockKeyhole size={19}/>
      <div><b>観戦リンクを持つ人だけ</b>
        <p>ONにすると、リンクを転送された人も観戦できます。非公開の手札や伏せ札、プレイヤー名は表示しません。</p>
        <p>同じ部屋の再戦にも適用され、作成者がOFFにすると観戦は終了します。</p>
      </div>
    </div>
    {s.host&&s.access&&<Share key={s.access} access={s.access}/>}
    {s.host?<button className={on||pending?'sub':'primary'} disabled={busy} onClick={()=>choose(on||pending?'disable':'enable')}>
      {on?'観戦をOFFにする':pending?'申請を取り消す':s.started&&s.total>0?'同意を求める':'観戦をONにする'}
    </button>:answer?<div className="row audience-answer">
      <button className="sub" disabled={busy} onClick={()=>choose('decline')}>拒否する</button>
      <button className="primary" disabled={busy} onClick={()=>choose('allow')}><Check size={17}/>同意する</button>
    </div>:null}
  </>
}

function Controls({room,block}:{room:Seat;block:(value:boolean)=>void}){
  const controller=useSettings(room)
  const {settings:s,error,refresh}=controller
  const [open,toggle]=useState(false)
  useLayoutEffect(()=>{
    if(!open)return
    block(true)
    return ()=>block(false)
  },[block,open])
  const needsAnswer=s?.phase==='pending'&&!s.host&&!s.answered
  const title=label(s)
  return <>
    <button type="button" className="audience-toggle" data-state={needsAnswer?'ask':s?.phase}
      aria-haspopup="dialog" title={title} aria-label={title} onClick={()=>toggle(true)}>
      {s?.phase==='on'?<Eye/>:s?.phase==='pending'?<Hourglass/>:<EyeOff/>}
      <span aria-live="polite">{title}</span>
    </button>
    {open&&createPortal(<Modal className="audience-dialog" title="観戦設定" icon={<Eye/>} close={()=>toggle(false)}>
      {s?<Choices state={s} controller={controller}/>:error?
        <><p role="alert">{error.message}</p>{!error.ended&&<button className="sub" onClick={refresh}>再確認</button>}</>:<p role="status">設定を確認中…</p>}
    </Modal>,document.body)}
  </>
}
