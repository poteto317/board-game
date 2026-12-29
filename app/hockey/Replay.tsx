import {useLayoutEffect,useMemo,useRef,type CSSProperties} from 'react'
import {ArrowLeft,ArrowRight,ChartNoAxesCombined,FastForward,Pause,Play,RotateCcw,RotateCw,StepBack,StepForward} from 'lucide-react'
import {analyze,type Scene} from '../../lib/hockey/analysis'
import {fps} from '../../lib/hockey/sync'
import {sampleAt,type Film} from '../../lib/hockey/timeline'
import type {Pose} from '../../lib/hockey/tape'
import {painter} from './draw'
import {drawPaths} from './paths'
import {timestamp,usePlayback,type Playback} from './usePlayback'

function Table({pose,scene}:{pose:Pose;scene?:Scene}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const refresh=useRef<()=>void>(undefined)
  const view=useRef({pose,scene})
  useLayoutEffect(()=>{
    const el=canvas.current!,stage=el.parentElement!,draw=painter(el)
    function paint(){
      const {pose,scene}=view.current
      draw.draw(pose.field,0,false,scene?c=>drawPaths(c,scene):undefined)
    }
    function resize(){
      if(!stage.clientWidth||!stage.clientHeight)return
      draw.resize(stage.clientWidth,stage.clientHeight,false)
      refresh.current=paint
      paint()
    }
    const observer=new ResizeObserver(resize)
    observer.observe(stage)
    resize()
    return ()=>{observer.disconnect();refresh.current=undefined}
  },[])
  useLayoutEffect(()=>{
    view.current={pose,scene}
    refresh.current?.()
  },[pose,scene])
  const description=scene?scene.actual+' '+scene.advice:'下があなたの青、上が相手の赤、金色がパック'
  return <div className="hk-film-table"><canvas ref={canvas} role="img" aria-label={description}/></div>
}

function Score({pose,opponent,playing}:{pose:Pose;opponent:string;playing:boolean}){
  const label=pose.phase==='over'?'試合終了':pose.phase==='goal'?pose.scorer?'失点':'得点':
    pose.phase==='ready'?'サーブ前':playing?'再生中':'一時停止'
  return <div className="hk-tally" aria-label={'あなた '+pose.score[0]+' 対 '+pose.score[1]+' '+opponent}>
    <div className="hk-us"><span>あなた</span><b>{pose.score[0]}</b></div>
    <small>{label}</small>
    <div className="hk-them"><span>{opponent}</span><b>{pose.score[1]}</b></div>
  </div>
}

function Controls({film,scenes,player}:{film:Film;scenes:Scene[];player:Playback}){
  const {duration}=film
  const {tick,playing,seek,rate,toggle,setRate}=player
  const time=timestamp(tick),total=timestamp(duration)
  const button=playing?'一時停止':tick===duration?'最初から再生':'再生'
  return <div className="hk-player">
    <div className="hk-clock"><strong>{time}</strong><span>{film.coarse?'間引き・補間あり':'再生位置'}</span><span>{total}</span></div>
    <div className="hk-track" style={{'--progress':tick/duration*100+'%'} as CSSProperties}>
      <div className="hk-rail" aria-hidden="true">
        {scenes.map(s=><i key={s.end} className={s.scorer?'against':'for'} style={{left:s.end/duration*100+'%'}}/>)}
      </div>
      <input type="range" min="0" max={duration} step="1" value={tick} aria-label="再生位置"
        aria-valuetext={time+' / '+total} onPointerDown={()=>seek(tick)} onChange={e=>seek(e.target.valueAsNumber)}/>
    </div>
    <div className="hk-transport">
      <button onClick={()=>seek(tick-fps*5)} disabled={!tick} aria-label="5秒戻る"><RotateCcw size={18}/>5秒</button>
      <button onClick={()=>seek(tick-1)} disabled={!tick} aria-label="1コマ戻る" title="1コマ戻る"><StepBack size={20}/></button>
      <button onClick={toggle} className="hk-film-play" aria-label={button} title={button}>
        {playing?<Pause size={23} fill="currentColor"/>:tick===duration?<RotateCcw size={23}/>:<Play size={22} fill="currentColor"/>}
      </button>
      <button onClick={()=>seek(tick+1)} disabled={tick===duration} aria-label="1コマ進む" title="1コマ進む"><StepForward size={20}/></button>
      <button onClick={()=>seek(tick+fps*5)} disabled={tick===duration} aria-label="5秒進む">5秒<RotateCw size={18}/></button>
    </div>
    <div className="hk-rate" role="group" aria-label="再生速度">
      <span><FastForward size={15}/>速度</span>
      {[.25,.5,1,2].map(r=><button key={r} aria-pressed={r===rate} aria-label={r+'倍'} onClick={()=>setRate(r)}>{r}×</button>)}
    </div>
  </div>
}

function Moments({scenes,active,first,player}:{scenes:Scene[];active?:Scene;first:Scene;player:Playback}){
  const list=useRef<HTMLDivElement>(null)
  const {seek,playScene,playing,tick}=player
  const index=active?scenes.indexOf(active):-1
  const onDiagram=active&&!playing&&tick===active.start
  useLayoutEffect(()=>{
    const row=list.current,item=row?.children[index] as HTMLElement|undefined
    if(!row||!item)return
    if(item.offsetLeft<row.scrollLeft)row.scrollLeft=item.offsetLeft-3
    else if(item.offsetLeft+item.offsetWidth>row.scrollLeft+row.clientWidth)
      row.scrollLeft=item.offsetLeft+item.offsetWidth-row.clientWidth+3
  },[index])
  const next=scenes.find(s=>s.start>tick)
  const previous=scenes.slice().reverse().find(s=>s.end<tick)
  return <section className="hk-moments" aria-label="動きの分析">
    <div className="hk-index">
      <h3><ChartNoAxesCombined size={18}/>動きの分析 <small>全{scenes.length}場面</small></h3>
      <button aria-label="前の場面" disabled={!previous} onClick={()=>previous&&seek(previous.start)}><ArrowLeft size={18}/></button>
      <button aria-label="次の場面" disabled={!next} onClick={()=>next&&seek(next.start)}><ArrowRight size={18}/></button>
    </div>
    <div className="hk-points" ref={list}>
      {scenes.map((s,i)=><button key={s.end} className={'hk-scene '+(s.scorer?'against':'for')} aria-pressed={s===active}
        onClick={()=>seek(s.start)} aria-label={(i+1)+'点目 '+(s.scorer?'失点':'得点')+' '+s.poses[s.poses.length-1].score.join('対')+' '+timestamp(s.end)+' の動きを確認'}>
        <span>{s.scorer?'失点':'得点'} <b>{s.poses[s.poses.length-1].score.join('–')}</b></span>
        <small>{timestamp(s.end)}</small>
      </button>)}
    </div>
    {active?<div className="hk-finding">
      <h3>{active.title}</h3>
      <p><b>実際</b>{active.actual}</p>
      <p><b>{active.scorer?'改善例':'次のコツ'}</b>{active.advice}</p>
      {onDiagram&&<div className="hk-film-key"><span>青の動き</span><span>パック</span>{active.target&&<span>守る位置</span>}</div>}
      <div className="hk-repeat">
        {!onDiagram&&<button onClick={()=>seek(active.start)}>図で確認</button>}
        <button onClick={()=>playScene(active.start,active.end)}><Play size={15}/>この場面を再生</button>
      </div>
    </div>:<div className="hk-guide">
      <p>場面を選ぶと、得点前の動きを図で見られます。</p>
      <div className="hk-repeat"><button onClick={()=>seek(first.start)}>
        最初の{first.scorer?'失点':'得点'}を見る <ArrowRight size={17}/>
      </button></div>
      <p>時間バーで好きな位置に戻れます。再生ボタンの両隣で1コマずつ調整できます。</p>
    </div>}
  </section>
}

export function Replay({film,analysis,opponent}:{film:Film;analysis:boolean;opponent:string}){
  const scenes=useMemo(()=>analyze(film),[film])
  const first=scenes.find(s=>s.scorer===1)??scenes[0]
  const player=usePlayback(film.duration,analysis?first.start:0)
  const {tick,playing}=player
  const pose=sampleAt(film,tick)
  const active=scenes.find(s=>tick>=s.start&&tick<=s.end)
  return <div className="hk-film">
    <Table pose={pose} scene={active&&!playing&&tick===active.start?active:undefined}/>
    <Score pose={pose} opponent={opponent} playing={playing}/>
    <Controls film={film} scenes={scenes} player={player}/>
    <Moments scenes={scenes} active={active} player={player} first={first}/>
  </div>
}
