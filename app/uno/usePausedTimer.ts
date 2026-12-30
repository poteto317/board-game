import {useEffect,useLayoutEffect,useRef} from 'react'

const MIN_WAIT_MS=80
const isHidden=()=>typeof document!=='undefined'&&document.hidden

export function remainingAfterPause(remaining:number,startedAt:number|null,now:number,minWait=MIN_WAIT_MS):number{
  if(startedAt===null||now<startedAt)return remaining
  return Math.max(minWait,remaining-(now-startedAt))
}

type TimerState={remaining:number;startedAt:number|null;key:string|number;waitMs:number}

export function nextTimerState(
  state:TimerState,
  event:{type:'reset';key:string|number;waitMs:number}|{type:'pause';now:number}|{type:'start';now:number},
  minWait=MIN_WAIT_MS
):TimerState{
  if(event.type==='reset'){
    return {remaining:event.waitMs,startedAt:null,key:event.key,waitMs:event.waitMs}
  }
  if(event.type==='pause'){
    return {...state,remaining:remainingAfterPause(state.remaining,state.startedAt,event.now,minWait),startedAt:null}
  }
  return {...state,remaining:Math.max(minWait,state.remaining),startedAt:event.now}
}

export function usePausedTimer(blocked:boolean,resetKey:string|number,waitMs:number,onFire:()=>void){
  const timerRef=useRef<number|null>(null)
  const stateRef=useRef<TimerState>({remaining:waitMs,startedAt:null,key:resetKey,waitMs})
  const genRef=useRef(0)
  const fireRef=useRef(onFire)
  useEffect(()=>{fireRef.current=onFire},[onFire])

  const clearTimer=()=>{
    if(timerRef.current!==null){
      window.clearTimeout(timerRef.current)
      timerRef.current=null
    }
  }

  useLayoutEffect(()=>{
    const gen=genRef
    return ()=>{
      gen.current++
      clearTimer()
      stateRef.current=nextTimerState(stateRef.current,{type:'pause',now:Date.now()})
    }
  },[])

  useLayoutEffect(()=>{
    clearTimer()
    if(stateRef.current.key!==resetKey||stateRef.current.waitMs!==waitMs){
      stateRef.current=nextTimerState(stateRef.current,{type:'reset',key:resetKey,waitMs})
    }
    const pauseNow=()=>{
      clearTimer()
      stateRef.current=nextTimerState(stateRef.current,{type:'pause',now:Date.now()})
    }
    const arm=()=>{
      clearTimer()
      if(blocked||isHidden()){
        stateRef.current=nextTimerState(stateRef.current,{type:'pause',now:Date.now()})
        return
      }
      const gen=++genRef.current
      stateRef.current=nextTimerState(stateRef.current,{type:'start',now:Date.now()})
      const wait=stateRef.current.remaining
      timerRef.current=window.setTimeout(()=>{
        timerRef.current=null
        stateRef.current={...stateRef.current,startedAt:null}
        if(genRef.current!==gen||isHidden())return
        fireRef.current()
      },wait)
    }
    arm()
    document.addEventListener('visibilitychange',arm)
    window.addEventListener('pagehide',pauseNow)
    window.addEventListener('pageshow',arm)
    return ()=>{
      document.removeEventListener('visibilitychange',arm)
      window.removeEventListener('pagehide',pauseNow)
      window.removeEventListener('pageshow',arm)
      pauseNow()
    }
  },[blocked,resetKey,waitMs])
}
