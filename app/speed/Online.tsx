import {useState} from 'react'
import {Check,Flag,Home,LoaderCircle,Menu,Zap} from 'lucide-react'
import {other,type Side} from '../../lib/common'
import {activeBook} from '../../lib/player/book'
import {resultFor} from '../../lib/speed/records'
import type {Play} from '../../lib/speed/match'
import type {GameSound} from '../hockey/useRink'
import type {LiveSpeed} from '../roomClient'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import {Volume,Countdown} from './LocalArena'
import {Field} from './Field'
import {Finish} from './Finish'
import {SeatNotice} from '../SeatNotice'
import {useOnline} from './useOnline'

type Props={initial:LiveSpeed;close:()=>void;blocked:boolean;sound:GameSound}

export function Online({initial,close,blocked,sound}:Props){
  const {room:r,state,busy,disabled,warning,message,act,saved}=useOnline(initial)
  const [confirm,menu]=useState<number>()
  const {generation,round,seat,game,board,finished}=r
  const stamp={generation,round}
  const waiting=r.ready.includes(seat)
  const opponent=r.opponent?.name||'相手'
  const online=state==='open',lost=state==='closed'
  const canOpenMenu=!finished&&!lost
  const held=canOpenMenu&&confirm===round
  const note=lost?'接続終了':state==='recover'?'再接続中':online?busy?'送信中':'オンライン':'接続中'
  const returning=!activeBook()&&initial.finished&&initial.round===r.round&&initial.votes.includes(seat)
  const rematch=lost?'closed':r.votes.includes(seat)?'waiting':r.votes.includes(other(seat))?'invited':'available'
  function place(s:Side,play:Play){
    if(disabled||s!==seat)return 'wait' as const
    act({...stamp,type:'play',play})
    return null
  }

  // On re-entry both dialogs may mount together. Show the arena first,
  // then the result, so its controls stay on top in the native modal stack.
  return <><Modal title="スピード" icon={<Zap fill="currentColor"/>} className="sp-game sp-online"
    close={()=>canOpenMenu?menu(round):close()}
    action={<>
      <span className="sp-format"><i className={online?'live':''}/>{note}</span>
      {(!finished||returning)&&!lost&&<AudienceButton generation={generation}/>}
      <Volume sound={sound}/>
      {canOpenMenu&&<button className="icon" aria-label="対戦メニュー" onClick={()=>menu(round)}><Menu size={22}/></button>}
    </>}>
    {canOpenMenu&&!held&&<SeatNotice failed={warning}/>}
    <div className="sp-desk">
      {returning||lost&&!finished?<div className="sp-ready">
        <h3>{lost?'この画面では操作できません':'再戦の返事を待っています'}</h3>
        {lost&&<p role="alert">{message}</p>}
        <button className="link" onClick={close}><Home size={18}/>ホームに戻る</button>
      </div>:r.status==='standby'?<div className="sp-ready">
        <span>{r.invitation?'フレンド対戦':'部屋 '+r.code}　・　第{round}試合</span>
        <h3>2人そろいました</h3>
        <div className="sp-pair">
          {[seat,other(seat)].map(s=><div key={s}>
            <i className={s?'black':'red'}>{s?'♠ 黒':'♥ 赤'}</i><bdi>{seat===s?'あなた':opponent}</bdi>
            <small>{r.ready.includes(s)?<><Check size={15}/>準備OK</>:'準備中'}</small>
          </div>)}
        </div>
        <p>札を選んで、数字が1つ違う台をタップ。ドラッグでも置けます。KとAもつながります。</p>
        <p>2人が準備完了を押すと、3秒後にスタート！</p>
        <button className="primary sp-action" disabled={disabled||waiting||blocked} onClick={()=>act({...stamp,type:'ready'})}>
          {waiting?<><LoaderCircle size={18} className="spin"/>相手の準備待ち</>:'準備完了'}
        </button>
        <button className="link" onClick={close}><Home size={17}/>ホームに戻る</button>
      </div>:board?<Field board={board} seat={seat} opponent={opponent} sound={sound}
        disabled={disabled||blocked||held||!!finished} onPlay={place}/>:
        <Countdown seconds={Math.max(1,Math.ceil(((r.starts??r.now)-r.now)/1000))}/>}
      {message&&!finished&&!lost&&<span className="sp-toast" role="status">{message}</span>}
    </div>

    {held&&<Modal title="対戦メニュー" close={()=>menu(undefined)} className="sp-break">
      <p>オンライン対戦は、この画面を開いている間も進みます。</p>
      <SeatNotice failed={warning} menu/>
      <button className="primary" onClick={()=>menu(undefined)}>試合に戻る</button>
      <button className="link" onClick={close}><Home size={18}/>ホームに戻る</button>
      <button className="link" disabled={disabled||blocked} onClick={()=>{menu(undefined);act({...stamp,type:'quit'})}}><Flag size={18}/>投了する</button>
    </Modal>}
  </Modal>
    {/* A confirmed result is independent of the room's lifetime. */}
    {finished&&board&&!returning&&<Finish generation={generation} board={board} seat={seat} opponent={opponent} rematch={rematch} close={close}
      reason={game.outcome?.reason} busy={disabled||blocked} row={resultFor(board,seat,'online',finished)}
      message={message} saved={saved}
      again={()=>act({...stamp,type:'again'})}/>}
  </>
}
