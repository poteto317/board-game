import {useCallback,useEffect,useMemo,useState,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {Clapperboard,ScanSearch,Gauge,GitBranch,Pause,Play,RotateCw,SkipBack,SkipForward,StepBack,StepForward} from 'lucide-react'
import {sideName,titles,score,type Position} from '../lib/game'
import {levelNames} from '../lib/cpu/level'
import {notation} from '../lib/notation'
import {canPractice,replayPositions} from '../lib/replay'
import type {Result} from '../lib/results'
import {Modal} from './Modal'
import {Board} from './ReviewBoard'
import {movePlaces} from '../lib/places'
import {MoveKey,usePlaces} from './Places'
import {Analysis} from './Analysis'
import {GoTotals} from './JapaneseBoards'
import {Practice} from './Practice'
import type {useTable} from './useTable'

type Props={t:ReturnType<typeof useTable>;r:Result;close:()=>void}

function status(r:Result,pos:Position,final:boolean){
  if(final){
    const result=r.winner===null?'引き分け':sideName(r.kind,r.winner)+'の勝ち'
    return result+'・'+r.reason
  }
  const next=sideName(r.kind,pos.turn)+'の番'
  if(pos.passed!==undefined)return sideName(r.kind,pos.passed)+'はパス・'+next
  if(pos.check!==undefined)return (pos.shogi?'王手':'チェック')+'・'+next
  return next
}

export type ViewProps={
  r:Result
  frames:Position[]
  t:Props['t']
  index:number
  setIndex:(i:number)=>void
  reverse:boolean
  rotate:(v:boolean)=>void
}
function Player({r,frames,t,index,setIndex,reverse,rotate}:ViewProps){
  const [playing,play]=useState(false)
  const [speed,setSpeed]=useState(1)
  const [settings,configure]=useState(false)
  const flip=r.kind==='chess'||r.kind==='shogi'
  const end=frames.length-1,first=frames[0].ply
  const pos=frames[index],final=index===end
  const available=canPractice(pos)
  const previous=frames[index-1]
  const last=previous&&pos.last
  const caption=notation(pos,previous)
  const guide=usePlaces(useMemo(()=>movePlaces(pos,last),[pos,last]))
  const mode=r.mode==='practice'?'練習':r.mode==='cpu'?'CPU対戦':r.mode==='online'?'オンライン':'1台で対戦'
  const tally=pos.go?.captures??(pos.kind==='reversi'?score(pos):null)

  const seek=useCallback((n:number)=>{
    play(false)
    setIndex(Math.max(0,Math.min(end,n)))
  },[end,setIndex])
  function toggle(){
    if(!end)return
    guide.clear()
    if(final)setIndex(0)
    play(!playing)
  }
  useEffect(()=>{
    if(!playing||index===end)return
    const timer=window.setTimeout(()=>{
      if(index+1===end)play(false)
      setIndex(index+1)
    },1200/speed)
    return ()=>window.clearTimeout(timer)
  },[index,playing,end,speed,setIndex])
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(settings||e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.target instanceof HTMLInputElement)return
      const move:Record<string,number>={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:end}
      if(Object.hasOwn(move,e.key)){e.preventDefault();seek(move[e.key])}
    }
    function hide(){if(document.hidden)play(false)}
    window.addEventListener('keydown',key)
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      window.removeEventListener('keydown',key)
      document.removeEventListener('visibilitychange',hide)
    }
  },[index,end,settings,seek])
  return <div className={'replay-view '+r.kind}>
    <div className="replay-board"><Board pos={pos} reverse={reverse} guide={guide}
      marks={last&&last.to>=0?{view:'better',move:last,better:last}:undefined}/></div>
    <section className="replay-player" aria-label="棋譜の操作">
      <div className="replay-meta">
        <span>{mode}{r.level?'・'+levelNames[r.level]:''}</span>
        <time dateTime={new Date(r.at).toISOString()}>{new Date(r.at).toLocaleDateString('ja-JP')}</time>
        {end>0&&<button className="replay-speed" title="再生速度を変える" aria-label={'再生速度 '+speed+'倍'} onClick={()=>setSpeed(speed===2?0.5:speed===1?2:1)}>
          <Gauge size={17}/>{speed}×
        </button>}
        {flip&&<button className="icon" aria-label="盤を反転" aria-pressed={reverse} onClick={()=>rotate(!reverse)}><RotateCw size={18}/></button>}
      </div>
      <div className="replay-position" aria-live={playing?'off':'polite'}>
        <div><strong className="move-name" title={caption}>{last?
            <>{sideName(r.kind,previous.turn)}　<MoveKey pos={previous} move={last} guide={guide} passive={playing}/></>:caption}</strong>
          <span className="replay-count"><b>{pos.ply}</b> / {r.ply}手</span>
        </div>
        <div className="replay-state">
          <span>{status(r,pos,final)}</span>
          {tally&&<small>{pos.go?'取石 ':''}黒 {tally[0]}　白 {tally[1]}</small>}
        </div>
      </div>
      <div className="scrubber">
        <input type="range" aria-label="再生する手数" aria-valuetext={pos.ply+'手目'} min={first} max={r.ply} value={pos.ply}
          disabled={!end} onChange={e=>seek(e.target.valueAsNumber-first)}
          style={{'--played':(end?100*index/end:0)+'%'} as CSSProperties}/>
      </div>
      <div className="play-buttons" role="group" aria-label="再生操作">
        <button aria-label="最初の局面" disabled={!index} onClick={()=>seek(0)}><SkipBack/></button>
        <button aria-label="1手戻る" disabled={!index} onClick={()=>seek(index-1)}><StepBack/></button>
        <button className="play-toggle" aria-label={playing?'一時停止':final&&end?'最初から再生':'自動再生'} disabled={!end} onClick={toggle}>
          {playing?<Pause/>:<Play/>}
        </button>
        <button aria-label="1手進む" disabled={final} onClick={()=>seek(index+1)}><StepForward/></button>
        <button aria-label="最後の局面" disabled={final} onClick={()=>seek(end)}><SkipForward/></button>
      </div>
      <button className="primary position-cpu" disabled={!available} onClick={()=>{play(false);configure(true)}}>
        <GitBranch size={20}/>この局面からCPUと対戦
      </button>
      {!available&&<p className="replay-hint">{end?'1手戻ると、別の手を試せます。':'この局面は終局しています。'}</p>}
      {pos.go?.review&&<GoTotals pos={pos}/>}
      {!end&&first===0&&<p className="replay-hint">着手前に終局したため、初期局面のみ表示します。</p>}
    </section>
    {settings&&<Practice t={t} pos={pos} level={r.level} close={()=>configure(false)}/>}
  </div>
}

export function Replay({r,t,close,analyze=false}:Props&{analyze?:boolean}){
  const frames=useMemo(()=>replayPositions(r),[r])
  const [review,toggle]=useState(analyze)
  const [index,setIndex]=useState(0)
  const [reverse,rotate]=useState((r.kind==='chess'||r.kind==='shogi')&&r.side===1)
  const title=titles[r.kind]+(r.size?' '+r.size+'路':'')+(review?'・CPU分析':'・棋譜再生')
  const props={r,t,reverse,rotate,index,setIndex}
  const switcher=frames&&frames.length>1&&<button className="review-switch" onClick={e=>{
    e.currentTarget.closest('dialog')?.scrollTo(0,0)
    toggle(!review)
  }}>{review?<><Clapperboard size={17}/>棋譜再生</>:<><ScanSearch size={17}/>CPU分析</>}</button>
  return createPortal(<Modal className={'replay-dialog'+(review?' review-dialog':'')} title={title}
    icon={review?<ScanSearch size={23}/>:<Clapperboard size={23}/>} action={switcher} close={close}>
    {!frames?<p role="alert">この棋譜を読み込めませんでした。対戦成績はそのまま残ります。</p>:
      review?<Analysis {...props} frames={frames}/>:<Player {...props} frames={frames}/>}
  </Modal>,document.body)
}
