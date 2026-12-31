import {useEffect,useMemo,useRef,useState} from 'react'

const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Steps through the frames of the newest move before its result is shown. A move
 * is named by its number, so frames of an older one never overwrite a newer one.
 * Pair each replay with its starting state, even if it interrupts an older one.
 */
export function useReplay<G,F>(game:G,n:number,build:()=>F[]|undefined,paused:boolean,cue:(frames:F[],i:number)=>void){
  // On entry or after missed updates there is no matching pre-move state.
  const [pair,setPair]=useState<{n:number;latest:G;before:G|null}>({n,latest:game,before:null})
  if(pair.n!==n)setPair({n,latest:game,before:n===pair.n+1?pair.latest:null})
  const [step,setStep]=useState({n:0,i:0})
  const pending=pair.n===n&&pair.before!==null&&!still()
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

  const frame=frames&&!done?frames[i]:null
  // Only past positions from this move may contribute to streaks or impacts.
  const recent=frame&&frames?frames.slice(Math.max(0,i-12),i+1):[]
  return {frame,recent,visible:frame&&pair.before!==null?pair.before:game}
}
