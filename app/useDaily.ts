import {useMemo,useSyncExternalStore} from 'react'
import type {Kind} from '../lib/game'
import {dayKey,parseJournal} from '../lib/training/daily'
import {dailyData,lastDailyGame,watchDaily} from '../lib/training/dailyStore'

const dateNow=()=>dayKey()
const empty=()=>''
function watchDay(refresh:()=>void){
  let timer:number
  function schedule(){
    window.clearTimeout(timer)
    const now=new Date(),midnight=new Date(now)
    midnight.setHours(24,0,0,0)
    timer=window.setTimeout(check,Math.max(100,midnight.getTime()-now.getTime()+30))
  }
  function check(){refresh();schedule()}
  schedule()
  document.addEventListener('visibilitychange',check)
  window.addEventListener('focus',check)
  window.addEventListener('pageshow',check)
  return ()=>{
    window.clearTimeout(timer)
    document.removeEventListener('visibilitychange',check)
    window.removeEventListener('focus',check)
    window.removeEventListener('pageshow',check)
  }
}

export function useToday(){
  return useSyncExternalStore(watchDay,dateNow,empty)
}
export function useLastGame(){
  return useSyncExternalStore(watchDaily,lastDailyGame,()=>undefined)
}
export function useJournal(kind:Kind){
  const raw=useSyncExternalStore(watchDaily,()=>dailyData(kind),()=>null)
  return useMemo(()=>parseJournal(raw),[raw])
}
