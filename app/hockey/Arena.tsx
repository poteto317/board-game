import {useEffect,useRef} from 'react'
import {GraduationCap,House,Pause,Play,RotateCcw,Settings2,Trophy,Volume2,VolumeX} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {winning,type Mode} from '../../lib/hockey/match'
import {Modal} from '../Modal'
import {HockeySave,useHockeyResult} from './History'
import {useRink,type GameSound} from './useRink'

type Props={mode:Mode;sound:GameSound;blocked:boolean;again:()=>void;menu:()=>void;close:()=>void}

const lessonTips=[
  '青いマレットを動かそう',
  '青で金色のパックを打とう',
  '赤いゴールに入れよう'
]

export function Arena({mode,blocked,sound,again,menu,close}:Props){
  const {finish,id}=useHockeyResult()
  const {canvas,state,wide,paused,pause,resume}=useRink(mode,blocked,sound,finish)
  const {phase,lesson,blue,red,scorer,count}=state
  const over=phase==='over',training=mode==='lesson',duo=mode==='duo'
  const names=duo?['青','赤']:['あなた','CPU']
  const title=training?'操作練習':duo?'1台で対戦':'CPU・'+levelNames[mode]
  const hint=wide?'青は左、赤は右':'青は下、赤は上'
  const message=training?lessonTips[lesson]:hint+'。自陣をドラッグして操作'
  const winner=training?'練習クリア！':names[blue>red?0:1]+'の勝ち！'
  const overlay=useRef<HTMLDivElement>(null)
  useEffect(()=>{
    if(blocked)return
    const focus=over||paused?overlay.current:canvas.current
    focus?.focus({preventScroll:true})
  },[blocked,over,paused,canvas])
  function soundChange(){
    sound.toggle()
    canvas.current?.focus({preventScroll:true})
  }
  const board=<div className="hk-score" aria-label="スコア">
    <div className="hk-blue"><span>{names[0]}</span><b>{blue}</b></div>
    <small>{winning}点先取</small>
    <div className="hk-red"><b>{red}</b><span>{names[1]}</span></div>
  </div>
  return <Modal title="エアホッケー" className="hockey-room" close={over?close:pause}>
    <div className="hk-arena" data-wide={wide} data-phase={phase} data-paused={paused}
      onKeyDownCapture={e=>{if(e.repeat&&['Enter',' ','Escape'].includes(e.key))e.preventDefault()}}
      onClickCapture={e=>{if(e.detail>1&&e.target!==canvas.current)e.stopPropagation()}}>
      <header className="hk-hud">
        <button className="hk-icon" aria-label="一時停止" onClick={pause} disabled={over||paused}><Pause size={20} fill="currentColor"/></button>
        {training?<div className="hk-lesson" aria-live="polite"><span>練習 {lesson+1} / 3</span>{message}</div>:board}
        <button className="hk-icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={soundChange} disabled={over||paused}>
          {sound.enabled?<Volume2/>:<VolumeX/>}
        </button>
      </header>
      <div className="hk-stage">
        <canvas ref={canvas} tabIndex={paused||over?-1:0} role="application" aria-label={'エアホッケーの台。'+hint+'。ドラッグか矢印キーで青を操作。'+(duo?'赤はWASDキー。':'')}/>
        {phase==='ready'&&!training&&<span className="hk-count" key={count}>{count}</span>}
        {phase==='goal'&&scorer!==undefined&&<div className={'hk-goal '+(scorer?'hk-red':'hk-blue')}>
          <b>GOAL!</b><strong>{names[scorer]} +1</strong>
        </div>}
      </div>
      <footer className="hk-strip">
        <strong>{title}</strong>
        <span>{training?(lesson===0?'自陣を押したままドラッグ':'パックの後ろから相手側へ'):<>
          <span className="hk-pointer-help">{hint} ・ 自陣をドラッグ</span>
          <span className="hk-key-help">{duo?'青は矢印キー ・ 赤はWASDキー':'ドラッグ または 矢印キー'}</span>
        </>}</span>
        {training&&<button disabled={over||paused} onClick={again}><RotateCcw size={16}/>やり直す</button>}
      </footer>
      <span role="status" className="hk-sr">{training?message:names[0]+blue+'点、'+names[1]+red+'点'}</span>
      {(over||paused)&&<div className="hk-shade">
        <div ref={overlay} className="hk-break" tabIndex={-1} role="group" aria-label={over?winner:'一時停止中'}>
          <div className={'hk-badge '+(over&&red>blue?'hk-red':'hk-blue')}>
            {!over?<Pause fill="currentColor"/>:training?<GraduationCap/>:<Trophy/>}
          </div>
          <p>{title}</p>
          <h2>{over?winner:'一時停止中'}</h2>
          {training?<p>{over?'実戦では先に5点取ったら勝ち！':message}</p>:board}
          {over&&id!==undefined&&<HockeySave id={id}/>}
          {!over&&<p>{hint}。自陣をドラッグして操作。<br/>{duo?'青は矢印キー、赤はWASDキー。':'矢印キーでも操作できます。'}</p>}
          <div className="hk-actions">
            {!over?<button className="primary" onClick={resume}><Play size={19} fill="currentColor"/>再開する</button>:
              training?<button className="primary" onClick={menu}>対戦方法を選ぶ</button>:
              <button className="primary" onClick={again}><RotateCcw size={19}/>もう一度対戦</button>}
            {training?<button className="sub" onClick={again}>最初から練習</button>:
              over&&<button className="sub" onClick={menu}><Settings2 size={18}/>対戦方法を変える</button>}
            <button className="link" onClick={close}><House size={18}/>{over?'ホームに戻る':'終了してホームへ'}</button>
          </div>
        </div>
      </div>}
    </div>
  </Modal>
}
