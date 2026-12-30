import {useEffect,useMemo,useRef,useState} from 'react'

const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Steps through the frames of the newest move before its result is shown. A move
 * is named by its number, so frames of an older one never overwrite a newer one.
 * Returns the current frame, or null once there is nothing left to replay.
 */
export function useReplay<F>(n:number,build:()=>F[],paused:boolean,cue:(frames:F[],i:number)=>void){
  // Entering a table never replays a move that was made before.
  const [seen]=useState(n)
  const [step,setStep]=useState({n:0,i:0})
  const pending=n>seen&&!still()
  // The number names the replay; a fresh poll of it must not restart.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frames=useMemo(()=>pending?build():null,[n,pending])
  const i=step.n===n?Math.min(step.i,(frames?.length??1)-1):0
  const done=!!frames&&i>=frames.length-1
  // Callers rebuild the cue on every render; each frame is cued only once.
  const cued=useRef('')

  useEffect(()=>{
    if(!frames||paused||done)return
    const timer=window.setInterval(()=>{
      if(document.hidden)return
      setStep(old=>({n,i:(old.n===n?old.i:0)+1}))
    },16)
    return ()=>window.clearInterval(timer)
  },[frames,paused,done,n])

  useEffect(()=>{
    const key=n+':'+i
    if(!frames||cued.current===key||document.hidden)return
    cued.current=key
    cue(frames,i)
  })

  return frames&&!done?frames[i]:null
}

/** Keep the last visible turn and score until the replay reaches its final frame. */
export function useSettledGame<T extends object>(game:T,playing:boolean){
  const [settled,setSettled]=useState(game)
  if(!playing&&settled!==game)setSettled(game)
  return playing?settled:game
}
