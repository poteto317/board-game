import {useLayoutEffect,useRef,useState} from 'react'
import {Clock} from '../../lib/hockey/clock'
import {Controls} from '../../lib/hockey/controls'
import {createMatch,step,type Match,type Mode} from '../../lib/hockey/match'
import {dt,type Hit} from '../../lib/hockey/physics'
import {bindInput} from './input'
import {painter} from './draw'

function read(m:Match){
  return {phase:m.phase,lesson:m.lesson,blue:m.score[0],red:m.score[1],scorer:m.scorer,
    count:m.phase==='ready'?Math.ceil(m.wait):0}
}

type Runtime={pause:()=>void;resume:()=>void}
export type GameSound={enabled:boolean;toggle:()=>void;tap:(low:boolean,gain?:number)=>void}

export function useRink(mode:Mode,blocked:boolean,sound:GameSound,finish:(match:Match)=>void){
  const canvas=useRef<HTMLCanvasElement>(null)
  const [game]=useState(()=>createMatch(mode))
  const [state,publish]=useState(()=>read(game))
  const [paused,setPaused]=useState(false)
  const [wide,setWide]=useState(false)
  const runtime=useRef<Runtime|null>(null)
  const audio=useRef(sound)
  useLayoutEffect(()=>{audio.current=sound},[sound])

  useLayoutEffect(()=>{
    const el=canvas.current!,stage=el.parentElement!
    const draw=painter(el),controls=new Controls(game.mode),clock=new Clock()
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
    let turn=false,ready=false,stopped=false,frame=0,sinceSound=1
    let lastWidth=0,lastHeight=0,lastRatio=0
    let previous=read(game)
    const running=()=>!stopped&&game.phase!=='over'
    const input=bindInput(el,controls,()=>turn,running)
    function pause(){
      if(!running())return
      stopped=true
      cancelAnimationFrame(frame)
      clock.pause()
      input.clear()
      setPaused(true)
    }
    function size(){
      const {width,height}=stage.getBoundingClientRect()
      if(width<1||height<1)return
      const next=window.innerWidth>window.innerHeight,ratio=window.devicePixelRatio
      // ResizeObserver also reports the initial size. Reassigning canvas
      // dimensions would erase the frame we just painted on mount.
      if(ready&&next===turn&&width===lastWidth&&height===lastHeight&&ratio===lastRatio)return
      lastWidth=width;lastHeight=height;lastRatio=ratio
      if(ready&&next!==turn)pause()
      turn=next
      setWide(turn)
      draw.resize(width,height,turn)
      draw.draw(game.field,0,false)
      ready=true
    }
    const impact:Hit=(x,y,v,kind)=>{
      if(!reduce.matches)draw.flash(x,y,v,kind)
      if(v>95&&sinceSound>.055&&audio.current.enabled){
        audio.current.tap(kind==='pad',Math.min(.8,v/1600))
        sinceSound=0
      }
    }
    function render(now:number){
      if(!running())return
      let elapsed=0
      clock.advance(now,()=>{
        elapsed+=dt;sinceSound+=dt
        step(game,controls.targets(game.field,turn),impact)
      })
      if(previous.phase!==game.phase||previous.lesson!==game.lesson||
          (game.phase==='ready'&&previous.count!==Math.ceil(game.wait))){
        if(game.phase==='ready'&&previous.phase!=='ready'){
          if(game.mode==='lesson')input.clear()
          draw.clear()
        }
        if(game.phase==='goal'||game.phase==='over'){
          if(game.phase==='over')input.clear()
          if(audio.current.enabled)audio.current.tap(true)
        }
        if(game.phase==='over')finish(game)
        previous=read(game)
        publish(previous)
      }
      if(ready)draw.draw(game.field,elapsed,!reduce.matches&&game.phase==='play')
      if(running())frame=requestAnimationFrame(render)
    }
    function resume(){
      if(!stopped||document.hidden)return
      stopped=false
      setPaused(false)
      clock.pause()
      frame=requestAnimationFrame(render)
    }
    function visibility(){if(document.hidden)pause()}
    runtime.current={pause,resume}
    size()
    const observer=new ResizeObserver(size)
    observer.observe(stage)
    window.addEventListener('resize',size)
    window.addEventListener('blur',pause)
    window.addEventListener('pagehide',pause)
    document.addEventListener('visibilitychange',visibility)
    frame=requestAnimationFrame(render)
    visibility()
    return ()=>{
      stopped=true
      runtime.current=null
      cancelAnimationFrame(frame)
      input.dispose()
      observer.disconnect()
      window.removeEventListener('resize',size)
      window.removeEventListener('blur',pause)
      window.removeEventListener('pagehide',pause)
      document.removeEventListener('visibilitychange',visibility)
    }
  },[game,finish])

  useLayoutEffect(()=>{
    if(blocked)runtime.current?.pause()
  },[blocked])
  return {canvas,state,wide,paused,pause:()=>runtime.current?.pause(),
    resume:()=>{if(!blocked)runtime.current?.resume()}}
}
