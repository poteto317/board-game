import {useEffect,useState} from 'react'
import {Home,Pause,Play,Volume2,VolumeX,Zap} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import type {Play as Move} from '../../lib/speed/match'
import {visible} from '../../lib/speed/match'
import {resultFor} from '../../lib/speed/records'
import {newResultId,type Finish as End} from '../../lib/results'
import type {Side} from '../../lib/common'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {put,start,tick,type Mode} from './local'
import {Field} from './Field'
import {Finish} from './Finish'

type Props={mode:Mode;sound:GameSound;blocked:boolean;again:()=>void;close:()=>void;menu:()=>void}

export function Volume({sound}:{sound:GameSound}){
  return <button className="icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={sound.toggle}>
    {sound.enabled?<Volume2 size={20}/>:<VolumeX size={20}/>}
  </button>
}

export function Countdown({seconds}:{seconds:number}){
  return <div className="sp-count" role="status"><Zap fill="currentColor"/><b key={seconds}>{seconds}</b>
    <span>札を選んで、台をタップ</span><small>ドラッグでも出せます</small></div>
}

export function LocalArena({mode,sound,blocked,again,close,menu}:Props){
  const [game]=useState(()=>start(mode))
  const [board,show]=useState(()=>visible(game.match))
  const [count,setCount]=useState(3)
  const [paused,pause]=useState(false)
  const [finish,end]=useState<End>()
  const duo=mode==='duo',opponent=duo?'黒':'CPU'
  const inactive=paused||blocked||!!finish

  useEffect(()=>{
    function sleep(){pause(true)}
    function hidden(){if(document.hidden)sleep()}
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('pagehide',sleep)
    hidden()
    return ()=>{
      document.removeEventListener('visibilitychange',hidden)
      window.removeEventListener('pagehide',sleep)
    }
  },[])

  useEffect(()=>{
    if(inactive)return
    let last=performance.now(),frame=0
    function step(at:number){
      const m=game.match,phase=m.phase,[a,b]=m.piles,ready=m.ready[1]
      if(document.hidden){pause(true);return}
      tick(game,Math.min(150,at-last))
      last=at
      setCount(Math.max(0,Math.ceil(-game.now/1000)))
      if(m.phase!==phase||m.piles[0]!==a||m.piles[1]!==b||ready!==m.ready[1]){
        show(visible(m))
        if(sound.enabled)sound.tap(true,0.034)
      }
      if(m.winner!==null){
        end(old=>old??{id:newResultId(),at:Date.now()})
        return
      }
      frame=requestAnimationFrame(step)
    }
    frame=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(frame)
  },[game,inactive,sound])

  function onPlay(s:Side,p:Move){
    const fault=put(game,s,p)
    if(!fault){
      show(visible(game.match))
      if(game.match.winner!==null)end({id:newResultId(),at:Date.now()})
    }
    return fault
  }

  return <Modal title="スピード" className="sp-game" icon={<Zap fill="currentColor"/>} close={()=>pause(true)}
    action={<><span className="sp-format">{duo?'1台で2人':'CPU・'+levelNames[mode]}</span>
      <Volume sound={sound}/><button className="icon" aria-label="一時停止" onClick={()=>pause(true)}><Pause size={20} fill="currentColor"/></button></>}>
    <div className="sp-desk">
      {count>0?<Countdown seconds={count}/>:<Field board={board} seat={0} duo={duo} disabled={inactive}
        sound={sound} onPlay={onPlay} opponent={opponent}/>}
    </div>
    {paused&&!finish&&<Modal title="一時停止" close={()=>pause(false)} className="sp-break">
      <p>札を選び、数字が1つ違う台へ置きます。KとA、Aと2もつながります。</p>
      <button className="primary" onClick={()=>pause(false)}><Play size={18}/>再開</button>
      <button className="link" onClick={menu}>対戦方法に戻る</button>
      <button className="link" onClick={close}><Home size={17}/>ホームに戻る</button>
    </Modal>}
    {finish&&<Finish board={board} seat={0} duo={duo} opponent={opponent}
      row={duo?undefined:resultFor(board,0,mode,finish)} again={again} menu={menu} close={close}/>}
  </Modal>
}
