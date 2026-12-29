import {Controls} from '../../lib/hockey/controls'
import type {Mode} from '../../lib/hockey/match'
import type {Field} from '../../lib/hockey/physics'
import {bindInput} from './input'
import {painter} from './draw'

// Both local and network play release the active drag before changing axes.
export function surface(el:HTMLCanvasElement,mode:Mode|'online',field:()=>Field,
  running:()=>boolean,pause:()=>void,setWide:(wide:boolean)=>void){
  const stage=el.parentElement!
  const draw=painter(el),controls=new Controls(mode)
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)')
  let turn=false,ready=false,lastWidth=0,lastHeight=0,lastRatio=0
  const input=bindInput(el,controls,()=>turn,running)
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
    draw.draw(field(),0,false)
    ready=true
  }
  function visibility(){if(document.hidden)pause()}
  size()
  const observer=new ResizeObserver(size)
  observer.observe(stage)
  window.addEventListener('resize',size)
  window.addEventListener('blur',pause)
  window.addEventListener('pagehide',pause)
  document.addEventListener('visibilitychange',visibility)
  function paint(f:Field,elapsed:number,play:boolean){
    if(ready)draw.draw(f,elapsed,!reduce.matches&&play)
  }
  function dispose(){
    input.dispose()
    observer.disconnect()
    window.removeEventListener('resize',size)
    window.removeEventListener('blur',pause)
    window.removeEventListener('pagehide',pause)
    document.removeEventListener('visibilitychange',visibility)
  }
  return {input,controls,draw,reduce,paint,dispose,wide:()=>turn}
}
