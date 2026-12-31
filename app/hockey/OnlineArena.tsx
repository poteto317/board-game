import {useEffect,useRef,useState} from 'react'
import {Check,Globe,House,Pause,Play,RotateCcw,Trophy,Volume2,VolumeX,WifiOff} from 'lucide-react'
import {hockeyVotePending} from '../../lib/roomResume'
import {winning} from '../../lib/hockey/match'
import type {LiveHockey} from '../roomClient'
import {usePlayer} from '../usePlayer'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import {HockeySave} from './History'
import type {GameSound} from './useRink'
import {useOnlineRink} from './useOnlineRink'

type Props={initial:LiveHockey;close:()=>void;sound:GameSound;blocked:boolean}

function Pair({room}:{room:LiveHockey}){
  return <div className="hk-pair">
    {(['あなた',room.opponent?.name||'相手'] as const).map((name,i)=>{
      const ready=room.ready.includes(i===0?room.seat:room.seat===0?1:0)
      return <div key={i} className={i?'hk-red':'hk-blue'}>
        <span className="hk-disc" aria-hidden="true"/>
        <bdi>{name}</bdi>
        <small>{ready?<><Check size={15}/>準備OK</>:'準備中'}</small>
      </div>
    })}
    <strong aria-hidden="true">VS</strong>
  </div>
}

export function OnlineArena({initial,close,sound,blocked}:Props){
  const {canvas,wide,display,link,submit,retrySeat}=useOnlineRink(initial,sound,blocked,close)
  const player=usePlayer()
  const {room,connection,pending,error,saved}=link
  const offline=connection!=='connected',failed=connection==='failed'
  const {status,seat,rink,ready,votes}=room
  const blue=rink.score[seat],red=rink.score[1-seat]
  const over=!!room.finished,closed=status==='closed'
  const leaving=pending==='quit',paused=status==='paused'
  const waiting=ready.includes(seat),voted=votes.includes(seat)
  const returning=room.round===initial.round&&hockeyVotePending(initial)
  const generation=room.round+'/'+room.run
  const [confirm,setConfirm]=useState<string|null>(null)
  const confirming=confirm===generation&&!over&&!closed
  const offlineExit=offline&&leaving
  const slow=display.waiting&&status==='playing'
  const playing=status==='playing'&&!confirming&&!pending&&!offline&&!slow
  const hint=wide?'自分は左側の青':'自分は下側の青'
  const winner=blue>red?'あなたの勝ち！':'相手の勝ち！'
  const title=failed?'接続できません':offlineExit?'終了を確認できません':offline?'再接続中…':confirming?'試合を終了しますか？':
    returning&&!closed?'再戦の準備中':over&&!returning?winner:closed?'試合が終了しました':slow?'相手の通信を待っています':
      paused||pending==='pause'?'一時停止中':'試合の準備'
  const overlay=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(!blocked)(playing?canvas.current:overlay.current)?.focus({preventScroll:true})
  },[playing,blocked,canvas,confirming])
  function confirmExit(){
    submit('pause')
    setConfirm(generation)
  }
  function back(){
    if(blocked||leaving)return
    if(failed||closed)close()
    else if(over)submit('quit')
    else if(confirming)setConfirm(null)
    else if(playing)submit('pause')
    else confirmExit()
  }
  const board=returning?null:<div className="hk-score" aria-label="スコア">
    <div className="hk-blue"><span>あなた</span><b>{blue}</b></div>
    <small>{winning}点先取</small>
    <div className="hk-red"><b>{red}</b><span>相手</span></div>
  </div>
  const scored=rink.scorer===seat
  return <Modal title="エアホッケー" className="hockey-room" close={back}>
    <div className="hk-arena hk-online" data-wide={wide} data-phase={display.phase} data-status={status}
      onKeyDownCapture={e=>{if(e.repeat&&['Enter',' ','Escape'].includes(e.key))e.preventDefault()}}>
      <header className="hk-hud">
        <AudienceButton/>
        <button className="hk-icon" aria-label="一時停止" onClick={()=>submit('pause')} disabled={!playing}>
          <Pause size={20} fill="currentColor"/>
        </button>
        {returning?<strong>再戦待ち</strong>:board}
        <button className="hk-icon" aria-label="効果音" aria-pressed={sound.enabled} disabled={!playing}
          onClick={()=>{sound.toggle();canvas.current?.focus({preventScroll:true})}}>
          {sound.enabled?<Volume2/>:<VolumeX/>}
        </button>
      </header>
      <div className="hk-stage">
        <canvas ref={canvas} aria-hidden={returning||undefined} tabIndex={playing?0:-1} role="application"
          aria-label={'エアホッケーの台。'+hint+'。ドラッグか矢印キーで操作。'}/>
        {playing&&display.count>0&&<span className="hk-count" key={display.count}>{display.count}</span>}
        {playing&&rink.phase==='goal'&&display.phase==='goal'&&<div className={'hk-goal '+(scored?'hk-blue':'hk-red')}>
          <b>GOAL!</b><strong>{scored?'あなた':'相手'} +1</strong>
        </div>}
      </div>
      <footer className="hk-strip">
        <strong>オンライン対戦</strong><span>{hint} ・ ドラッグで操作</span>
      </footer>
      {!returning&&<span role="status" className="hk-sr">あなた{blue}点、相手{red}点</span>}
      {!playing&&<div className="hk-shade">
        <div className="hk-break" tabIndex={-1} ref={overlay} role="group" aria-label={title}>
          <div className="hk-network"><Globe size={16}/>オンライン対戦</div>
          {over&&!returning&&<div className={'hk-badge '+(red>blue?'hk-red':'hk-blue')}><Trophy/></div>}
          <h2>{title}</h2>
          {status==='standby'&&!confirming&&!offline?<Pair room={room}/>:board}
          {status==='standby'&&!player&&room.opponent&&!confirming&&!offline&&
            <small className="hk-guest-note">相手のリプレイには、名前を含めず両者の動きが残ります。</small>}
          {over&&!returning&&saved!==undefined&&<HockeySave id={saved} fetching={link.fetchingFilm}/>}
          {link.roomFailed&&!error&&!offline&&<p role="alert">
            {closed||over&&!voted&&pending!=='again'?'部屋の情報を削除できませんでした。':'部屋を保存できませんでした。画面を閉じると戻れないことがあります。'}
            <button className="link" onClick={retrySeat}>再試行</button>
          </p>}
          {error&&<p role="alert">{error}</p>}
          {offline&&!error&&<p><WifiOff size={18}/> {offlineExit?'相手に終了が伝わっていない可能性があります。':'通信を確認してください。'}</p>}
          {!offline&&closed&&<p>相手が退出しました。{!over&&'この試合は記録に残りません。'}</p>}
          {!offline&&confirming&&<p>相手の試合も終了します。<br/>この試合は記録に残りません。</p>}
          {!confirming&&!closed&&!offline&&!over&&!slow&&
            <p>{paused?room.reason==='offline'?'通信が途切れたため停止しました。':room.pausedBy===seat?'あなたが一時停止しました。':'相手が一時停止しました。':
              <>{hint}。自陣をドラッグして<br/>先に5点取れば勝ち！</>}</p>}
          <div className="hk-actions">
            {offline?<button className="link" onClick={close}><House size={18}/>{failed?'ホームに戻る':'通信を待たずにホームへ'}</button>:
              confirming?<><button className="sub" disabled={leaving} onClick={()=>setConfirm(null)}>戻る</button>
                <button className="danger" disabled={leaving} onClick={()=>submit('quit')}>終了してホームへ</button></>:
              closed||over?<>{!closed&&!error&&<button className="primary" disabled={!!pending||voted} onClick={()=>submit('again')}>
                {voted?'相手の返事を待っています':<><RotateCcw size={18}/>もう一度対戦</>}</button>}
                <button className="link" disabled={!!pending} onClick={closed?close:()=>submit('quit')}><House size={18}/>ホームに戻る</button></>:
              <>{!slow&&<button className="primary" disabled={!!pending||waiting} onClick={()=>submit('ready')}>
                {waiting?'相手の準備を待っています':<><Play size={18} fill="currentColor"/>{paused?'再開する':'準備完了'}</>}</button>}
                <button className="link" disabled={leaving} onClick={confirmExit}>試合を終了</button></>}
          </div>
        </div>
      </div>}
    </div>
  </Modal>
}
