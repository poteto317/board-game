import {useEffect,useMemo,useState,type CSSProperties} from 'react'
import {createPortal} from 'react-dom'
import {Clapperboard,Gauge,GitBranch,Pause,Play,RotateCw,SkipBack,SkipForward,StepBack,StepForward} from 'lucide-react'
import {sideName,titles,score,square,type Position} from '../lib/game'
import {levelNames} from '../lib/cpu/level'
import {shogiSquare,symbols} from '../lib/shogi'
import {canPractice,replayPositions} from '../lib/replay'
import type {Result} from '../lib/results'
import {Modal} from './Modal'
import {Field} from './Field'
import {GoBoard,GoTotals,pointName,ShogiBoard} from './JapaneseBoards'
import {pieceNames} from './Pieces'
import {Practice} from './Practice'
import type {useTable} from './useTable'

type Props={t:ReturnType<typeof useTable>;r:Result;close:()=>void}

function notation(p:Position,previous?:Position){
  const {kind,last}=p
  if(!previous)return p.ply?p.ply+'手目から再生':'初期局面'
  if(!last)return '対局を再開'
  const {from,to,control,promotion,drop}=last
  const side=sideName(kind,previous.turn)+' '
  if(control==='pass')return side+'パス'
  switch(kind){
    case 'shogi':{
      const piece=drop??previous.cells[from!][1]
      return side+shogiSquare(to)+symbols[piece]+(drop?'打':promotion?'成':'')+
        (from===undefined?'':'（'+shogiSquare(from)+'）')
    }
    case 'chess':{
      const piece=previous.cells[from!][1]
      if(piece==='k'&&Math.abs(to-from!)===2)return side+'キャスリング'
      return side+pieceNames[piece]+' '+square(from!)+' → '+square(to)+(promotion?' ＝ '+pieceNames[promotion]:'')
    }
    case 'go':return side+pointName(to,p.go!.n)
    case 'gomoku':return side+String.fromCharCode(65+to%15)+(15-Math.floor(to/15))
    case 'reversi':return side+square(to).toUpperCase()
  }
}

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

function Board({pos,reverse}:{pos:Position;reverse:boolean}){
  if(pos.kind==='go')return <GoBoard pos={pos} disabled/>
  if(pos.kind==='shogi')return <ShogiBoard pos={pos} reverse={reverse} disabled/>
  return <Field pos={pos} reverse={reverse} disabled move={()=>{}}/>
}

function Player({r,frames,t}:{r:Result;frames:Position[];t:Props['t']}){
  const [index,setIndex]=useState(0)
  const [playing,play]=useState(false)
  const [speed,setSpeed]=useState(1)
  const [settings,configure]=useState(false)
  const flip=r.kind==='chess'||r.kind==='shogi'
  const [reverse,rotate]=useState(flip&&r.side===1)
  const end=frames.length-1,first=frames[0].ply
  const pos=frames[index],final=index===end
  const available=canPractice(pos)
  const caption=notation(pos,frames[index-1])
  const mode=r.mode==='practice'?'練習':r.mode==='cpu'?'CPU対戦':r.mode==='online'?'オンライン':'1台で対戦'
  const tally=pos.go?.captures??(pos.kind==='reversi'?score(pos):null)

  function seek(n:number){
    play(false)
    setIndex(Math.max(0,Math.min(end,n)))
  }
  function toggle(){
    if(!end)return
    if(final)setIndex(0)
    play(!playing)
  }
  useEffect(()=>{
    if(!playing)return
    if(index===end){play(false);return}
    const timer=window.setTimeout(()=>setIndex(index+1),1200/speed)
    return ()=>window.clearTimeout(timer)
  },[index,playing,end,speed])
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
  },[index,end,settings])
  return <div className={'replay-view '+r.kind}>
    <div className="replay-board"><Board pos={pos} reverse={reverse}/></div>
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
        <div><strong className="move-name">{caption}</strong>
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

export function Replay({r,t,close}:Props){
  const frames=useMemo(()=>replayPositions(r),[r])
  return createPortal(<Modal className="replay-dialog" title={titles[r.kind]+(r.size?' '+r.size+'路':'')+'・棋譜再生'} icon={<Clapperboard size={23}/>} close={close}>
    {frames?<Player r={r} t={t} frames={frames}/>:<p role="alert">この棋譜を読み込めませんでした。対戦成績はそのまま残ります。</p>}
  </Modal>,document.body)
}
