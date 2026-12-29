import {useLayoutEffect,useState} from 'react'
import {fps} from '../../lib/hockey/sync'
import {clamp} from '../../lib/hockey/physics'

export function usePlayback(duration:number,start:number){
  const [state,set]=useState({tick:start,playing:false,rate:1,until:duration})
  const {playing,rate}=state
  // Manual seeks and the timer share one ordered state queue. A callback
  // already queued when a drag starts cannot push the paused playhead.
  useLayoutEffect(()=>{
    if(!playing)return
    let frame=0,last=performance.now(),fraction=0
    function paint(now:number){
      fraction+=Math.max(0,now-last)*fps*rate/1000
      last=now
      const advance=Math.floor(fraction)
      fraction-=advance
      if(advance)set(s=>{
        if(!s.playing)return s
        const tick=Math.min(s.until,s.tick+advance)
        return {...s,tick,playing:tick<s.until}
      })
      frame=requestAnimationFrame(paint)
    }
    let wide=innerWidth>innerHeight
    const pause=()=>set(s=>({...s,playing:false}))
    function visibility(){if(document.hidden)pause()}
    function resize(){
      const next=innerWidth>innerHeight
      if(next!==wide)pause()
      wide=next
    }
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('pagehide',pause)
    window.addEventListener('orientationchange',pause)
    window.addEventListener('resize',resize)
    frame=requestAnimationFrame(paint)
    return ()=>{
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('pagehide',pause)
      window.removeEventListener('orientationchange',pause)
      window.removeEventListener('resize',resize)
    }
  },[playing,rate])
  function seek(position:number){
    set(s=>({...s,tick:clamp(Math.round(position),0,duration),playing:false,until:duration}))
  }
  function toggle(){
    set(s=>s.playing?{...s,playing:false}:
      {...s,tick:s.tick===duration?0:s.tick,until:s.tick===s.until?duration:s.until,playing:true})
  }
  function playScene(tick:number,until:number){set(s=>({...s,tick,until,playing:true}))}
  function setRate(rate:number){set(s=>({...s,rate}))}
  return {tick:state.tick,playing,rate,seek,toggle,setRate,playScene}
}

export type Playback=ReturnType<typeof usePlayback>
export function timestamp(tick:number){
  const hundredths=Math.round(tick*100/fps)
  const pair=(n:number)=>String(Math.floor(n)).padStart(2,'0')
  return pair(hundredths/6000)+':'+pair(hundredths/100%60)+'.'+pair(hundredths%100)
}
