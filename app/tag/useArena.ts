import {useLayoutEffect,useRef,useState} from 'react'
import {actors,hz} from '../../lib/tag/catalog'
import type {Match} from '../../lib/tag/match'
import {stand} from '../../lib/tag/motion'
import {activeBook} from '../../lib/player/book'
import {resultFor,saveTag,storedTag,type TagResult} from '../../lib/tag/records'
import {controls} from './input'
import {paint} from './draw'
import type {Engine} from './local'

export type GameSound={enabled:boolean;toggle:()=>void;tap:(low:boolean,gain?:number)=>void}

function status(m:Match,seat:number){
  const r=m.runners[seat]
  return {tick:m.tick,it:m.it,lock:m.lock,x:Math.round(r.x),y:Math.round(r.y),
    seconds:Math.ceil((m.limit-Math.max(0,m.tick))/hz),over:m.tick>=m.limit,
    energy:r.stamina/actors[r.actor].stamina,tired:r.tired,stuck:r.stuck,freeze:r.freeze,trap:r.trap,
    runners:m.runners.map(p=>({stuck:p.stuck,tags:p.tags,actor:p.actor}))}
}

export function useArena(engine:Engine,blocked:boolean,sound:GameSound){
  const canvas=useRef<HTMLCanvasElement>(null),stick=useRef<HTMLDivElement>(null),dash=useRef<HTMLButtonElement>(null)
  const audio=useRef(sound)
  const [owner]=useState(()=>activeBook())
  const [saved,record]=useState<TagResult|null>(null)
  const done=useRef(false)
  const [hud,set]=useState(()=>status(engine.initial,engine.seat))
  const online=engine.level==='online'
  const [pause,stop]=useState(()=>!online&&document.hidden)

  useLayoutEffect(()=>{audio.current=sound},[sound])
  useLayoutEffect(()=>{
    function hidden(){
      if(!online&&document.hidden)stop(true)
    }
    function lost(){if(!online)stop(true)}
    document.addEventListener('visibilitychange',hidden)
    window.addEventListener('blur',lost)
    return ()=>{
      document.removeEventListener('visibilitychange',hidden)
      window.removeEventListener('blur',lost)
    }
  },[online])
  useLayoutEffect(()=>{
    const field=canvas.current!,pad=stick.current!,button=dash.current!
    const ctx=field.getContext('2d',{alpha:false})!
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
    const off=blocked||pause
    const ctrl=off?null:controls(window,pad,field,button,v=>{
      pad.style.setProperty('--dx',v.x*29+'%')
      pad.style.setProperty('--dy',v.y*29+'%')
      button.dataset.down=String(v.dash)
    })
    const {seat}=engine
    let frame=0,last=0,previous=-1,it=-1,stuck=0
    function render(time:number){
      const elapsed=last?Math.max(0,Math.min((time-last)/1000,.25)):0
      last=time
      const m=engine.frame(ctrl?.read()??stand,elapsed,time)
      const me=m.runners[seat]
      if(audio.current.enabled&&it>=0){
        if(it!==m.it)audio.current.tap(seat===m.it,.15)
        else if(!stuck&&me.stuck)audio.current.tap(true,.12)
        else if(previous<0&&m.tick>=0)audio.current.tap(false,.11)
      }
      it=m.it
      stuck=me.stuck
      if(m.tick!==previous||m.tick>=m.limit||!elapsed)set(status(m,seat))
      previous=m.tick
      paint(ctx,m,seat,time,reduce.matches)
      if(m.tick>=m.limit){
        const finish=engine.finish()
        if(!done.current&&finish){
          done.current=true
          const r=resultFor(m,seat,engine.level,finish)
          if(owner&&owner===activeBook()&&r&&(online?storedTag(r):saveTag(r)))record(r)
        }
        ctrl?.dispose()
        return
      }
      if(!off||online)frame=requestAnimationFrame(render)
    }
    render(performance.now())
    return ()=>{
      cancelAnimationFrame(frame)
      ctrl?.dispose()
      engine.release?.()
    }
  },[engine,owner,online,pause,blocked])
  return {canvas,stick,dash,hud,saved,pause,stop}
}
