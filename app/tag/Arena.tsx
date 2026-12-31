import {Bot,House,Pause,Play,RotateCcw,Settings2,Trophy,Volume2,VolumeX,Zap} from 'lucide-react'
import type {CSSProperties,ReactNode} from 'react'
import {levelNames} from '../../lib/cpu/level'
import {courses,hz} from '../../lib/tag/catalog'
import {tagSaveStatus} from '../../lib/tag/records'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import {usePlayer} from '../usePlayer'
import {ActorArt} from './Art'
import {colors} from './draw'
import {tagMessage} from './status'
import {useArena,type GameSound} from './useArena'
import type {Engine} from './local'

export type {GameSound} from './useArena'
type Props={
  engine:Engine;blocked:boolean;sound:GameSound;close:()=>void
  again?:()=>void;menu?:()=>void;notice?:ReactNode;generation?:string
}

export function Arena({engine,blocked,sound,again,menu,close,notice,generation}:Props){
  const {seat,initial:{options},level,names}=engine
  const online=level==='online',course=courses[options.course]
  const {canvas,stick,dash,hud,saved,pause,stop}=useArena(engine,blocked,sound)
  const {it,tick,seconds,over,energy,stuck,tired}=hud
  const player=usePlayer()
  const end=over&&it===seat
  const tone=(i:number)=>({'--seat':colors[i]} as CSSProperties)
  const how=online?'オンライン':levelNames[level]
  const leave=()=>over?close():stop(!pause)
  const trap=stuck?course.traps[hud.trap].kind==='pit'?'落とし穴':'クモの巣':''
  const message=tagMessage(hud,seat,trap)
  const sync=over?tagSaveStatus(saved):null
  // Siblings open in drawing order even if re-entry mounts both dialogs
  // in the same render. A nested dialog would open before its parent.
  return <>
    <Modal className="tg-screen" title="鬼ごっこの試合" close={leave}>
      <div className="tag-arena" tabIndex={0} role="group" aria-label="矢印かWASDで移動、Shiftかスペースでダッシュ" data-it={it} data-seat={seat} data-tick={tick} data-energy={energy.toFixed(2)}
        data-x={hud.x} data-y={hud.y} data-stuck={stuck} data-over={over} style={tone(seat)}>
        <header className="tg-hud">
          <span className="tg-place"><b>{course.name}</b><small>{!online&&<Bot size={15}/>} {how}・{names.length}人</small></span>
          <strong className="tg-clock" data-alert={seconds<=10} aria-label={'残り'+seconds+'秒'}>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong>
          <div>{online&&!over&&<AudienceButton generation={generation}/>}<button className="icon" aria-label={sound.enabled?'音を消す':'音を出す'} onClick={sound.toggle}>
            {sound.enabled?<Volume2/>:<VolumeX/>}
          </button><button className="icon tg-break" aria-label={online?'退出メニュー':'一時停止'} onClick={leave}>{online?<House/>:<Pause fill="currentColor"/>}</button></div>
          <small className="tg-keys">矢印・WASD で移動<br/>Shift・スペースで<br/>ダッシュ</small>
        </header>
        <div className="tg-roster" aria-label="参加者">
          {hud.runners.map((r,i)=><div key={i} className="tg-player" style={tone(i)} data-it={it===i} data-stuck={r.stuck>0}>
            <i>{i+1}</i><ActorArt id={r.actor}/><span>{i===seat?'あなた':names[i]}</span>
            {it===i&&<b>鬼</b>}
          </div>)}
        </div>
        <div className="tg-zone">
          <canvas ref={canvas} className="tg-field" width={1440} height={1152} role="img" aria-label={course.name+'・ドラッグで移動'}/>
          {tick<0&&<div className="tg-count">{Math.ceil(-tick/hz)}</div>}
          {notice}
        </div>
        <div className="tg-stick" ref={stick} aria-label="移動スティック"><span/></div>
        <div className="tg-condition">
          <strong className="tg-message" data-alert={!!stuck||it===seat} role="status">{message}</strong>
          <div className="tg-energy" data-tired={tired}>
            <span>{tired?'回復中':'スタミナ'}</span>
            <progress max={1} value={energy} aria-label="スタミナ"/>
          </div>
        </div>
        <button className="tg-boost" ref={dash} aria-label="ダッシュ" data-tired={tired}>
          <Zap fill="currentColor"/><b>ダッシュ</b>
        </button>
        <p className="tg-tip">ドラッグで移動・長押しでダッシュ<span>　矢印 / WASD ＋ Shift</span></p>
      </div>
    </Modal>
    {pause&&!over&&<Modal title={online?'部屋を離れますか？':'一時停止'} className="tg-pause" close={()=>stop(false)}>
      <p>{online?'離れている間も試合は進みます。操作を止めても最後に鬼なら負けです。':'矢印かWASD、またはドラッグで移動。ダッシュはボタンかShiftを押している間だけです。'}</p>
      <button className="primary" onClick={()=>stop(false)}><Play size={19}/>{online?'試合に戻る':'再開'}</button>
      {menu&&<button className="sub" onClick={menu}><Settings2 size={18}/>設定に戻る</button>}
      <button className="link" onClick={close}><House size={18}/>ホームに戻る</button>
    </Modal>}
    {over&&<Modal title="試合終了" className="tg-finish" close={close} action={online&&<AudienceButton generation={generation}/>}>
      <div className="tg-medal" data-loss={end}><Trophy size={28}/>{end?'あなたの負け':'あなたの勝ち！'}</div>
      <p>最後の鬼は <b>{it+1}番・{seat===it?'あなた':names[it]}</b></p>
      <div className="tg-scores">
        {hud.runners.map((r,i)=><div key={i} className="tg-score" style={tone(i)}>
          <i>{i+1}</i><ActorArt id={r.actor}/><b>{i===seat?'あなた':names[i]}</b>
          <span>タッチ {r.tags}回</span><strong>{i===it?'負け':'勝ち'}</strong>
        </div>)}
      </div>
      <small role="status">{!player?'ゲストの試合は記録に残りません。':sync==='failed'?'成績を保存できませんでした。':
        sync==='saved'?'成績を保存しました。':sync==='saving'?'成績を保存中です。':'成績の保存を確認できません。通信状態を確認してください。'}</small>
      {again&&<button className="primary" onClick={again}><RotateCcw size={18}/>{online?'新しい部屋をつくる':'もう一度'}</button>}
      {menu&&<button className="sub" onClick={menu}><Settings2 size={18}/>設定に戻る</button>}
      <button className="link" onClick={close}><House size={18}/>ホームに戻る</button>
    </Modal>}
  </>
}
