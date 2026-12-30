import {useEffect} from 'react'

/**
 * Runs a resumable CPU search in short slices, then commits its choice. Hiding
 * the page or disabling the hook cancels it; it starts over when both return.
 * `position` names what is searched: a change drops the pending choice.
 */
export function useCpuSearch<T>(enabled:boolean,position:unknown,start:()=>Generator<undefined,T>,commit:(choice:T)=>void){
  useEffect(()=>{
    if(!enabled)return
    let timer:number|undefined
    let work=start()
    const cancel=()=>window.clearTimeout(timer)
    function think(since:number){
      const slice=performance.now()
      let step=work.next()
      while(!step.done&&performance.now()-slice<8)step=work.next()
      if(!step.done){timer=window.setTimeout(think,0,since);return}
      const choice=step.value
      timer=window.setTimeout(()=>{if(!document.hidden)commit(choice)},Math.max(0,700-(performance.now()-since)))
    }
    function arm(){
      cancel()
      if(document.hidden)return
      work=start()
      timer=window.setTimeout(()=>think(performance.now()),50)
    }
    arm()
    document.addEventListener('visibilitychange',arm)
    window.addEventListener('pagehide',cancel)
    window.addEventListener('pageshow',arm)
    return ()=>{
      cancel()
      document.removeEventListener('visibilitychange',arm)
      window.removeEventListener('pagehide',cancel)
      window.removeEventListener('pageshow',arm)
    }
    // start and commit only read the position this effect belongs to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[enabled,position])
}
