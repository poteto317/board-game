import {useEffect,useMemo,useRef,useState} from 'react'
import type {Last} from '../../lib/billiards/session'
import {simulate,type Balls} from '../../lib/billiards/physics'
import {cueAt} from '../../lib/billiards/replay'
import type {GameSound} from '../hockey/useRink'

const still=()=>matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Replays the newest shot before showing its result. A shot is identified by its
 * number, so frames of an older shot can never overwrite a newer table.
 */
export function usePlayback(last:Last|undefined,balls:Balls,paused:boolean,sound:GameSound){
  const n=last?.n??0
  // Entering a table never replays a shot that was taken before.
  const [seen]=useState(n)
  const [step,setStep]=useState({n:0,i:0})
  const pending=!!last&&n>seen&&!still()
  // The shot number names the replay; a fresh poll of it must not restart.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const frames=useMemo(()=>pending?simulate(last!.before,last!.shot,true).frames:null,[n,pending])
  const i=step.n===n?Math.min(step.i,(frames?.length??1)-1):0
  // The sound setting is rebuilt on every render; play each frame only once.
  const heard=useRef('')

  const done=!!frames&&i>=frames.length-1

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
    if(!frames||heard.current===key||document.hidden)return
    heard.current=key
    const cue=cueAt(frames,i)
    if(cue&&sound.enabled)sound.tap(cue==='drop',cue==='drop'?.7:1)
  },[frames,i,n,sound])

  const playing=!!frames&&!done
  return {shown:playing?frames[i]:balls,playing}
}
