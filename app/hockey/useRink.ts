import {useLayoutEffect,useRef,useState} from 'react'
import {activeBook} from '../../lib/player/book'
import {newTape,capture} from '../../lib/hockey/tape'
import {ticks} from '../../lib/hockey/sync'
import {Clock} from '../../lib/hockey/clock'
import {surface} from './surface'
import {createMatch,step,type Match,type Mode} from '../../lib/hockey/match'
import {dt,type Hit} from '../../lib/hockey/physics'

function read(m:Match){
  return {phase:m.phase,lesson:m.lesson,blue:m.score[0],red:m.score[1],scorer:m.scorer,
    count:m.phase==='ready'?Math.ceil(m.wait):0}
}

type Runtime={pause:()=>void;resume:()=>void}
export type GameSound={enabled:boolean;toggle:()=>void;tap:(low:boolean,gain?:number)=>void}

function recording(game:Match){
  if(game.mode==='duo'||game.mode==='lesson'||!activeBook())return
  const tape=newTape()
  capture(tape,0,game)
  let steps=0
  function record(){
    steps++
    if(steps%ticks===0||game.phase==='over')capture(tape,Math.ceil(steps/ticks),game)
  }
  return {tape,record}
}

export function useRink(mode:Mode,blocked:boolean,sound:GameSound,finish:(match:Match,data?:string)=>void){
  const canvas=useRef<HTMLCanvasElement>(null)
  const [game]=useState(()=>createMatch(mode))
  const [trace]=useState(()=>recording(game))
  const [state,publish]=useState(()=>read(game))
  const [paused,setPaused]=useState(false)
  const [wide,setWide]=useState(false)
  const runtime=useRef<Runtime|null>(null)
  const audio=useRef(sound)
  useLayoutEffect(()=>{audio.current=sound},[sound])

  useLayoutEffect(()=>{
    const clock=new Clock()
    let stopped=false,frame=0,sinceSound=1
    let previous=read(game)
    const running=()=>!stopped&&game.phase!=='over'
    const {input,controls,draw,reduce,paint,dispose,wide}=surface(canvas.current!,game.mode,()=>game.field,running,pause,setWide)
    function pause(){
      if(!running())return
      stopped=true
      cancelAnimationFrame(frame)
      clock.pause()
      input.clear()
      setPaused(true)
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
        step(game,controls.targets(game.field,wide()),impact)
        trace?.record()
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
        if(game.phase==='over')finish(game,trace?.tape.data)
        previous=read(game)
        publish(previous)
      }
      paint(game.field,elapsed,game.phase==='play')
      if(running())frame=requestAnimationFrame(render)
    }
    function resume(){
      if(!stopped||document.hidden)return
      stopped=false
      setPaused(false)
      clock.pause()
      frame=requestAnimationFrame(render)
    }
    runtime.current={pause,resume}
    frame=requestAnimationFrame(render)
    if(document.hidden)pause()
    return ()=>{
      stopped=true
      runtime.current=null
      cancelAnimationFrame(frame)
      dispose()
    }
  },[game,finish,trace])

  useLayoutEffect(()=>{
    if(blocked)runtime.current?.pause()
  },[blocked])
  return {canvas,state,wide,paused,pause:()=>runtime.current?.pause(),
    resume:()=>{if(!blocked)runtime.current?.resume()}}
}
