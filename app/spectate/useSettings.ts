import {useEffect,useRef,useState} from 'react'
import {activeBook} from '../../lib/player/book'
import type {Decision,Settings} from '../../lib/spectate/policy'
import {playerRequest,RoomError} from '../roomClient'

export type Seat={code:string;token:string;table?:string;watchId?:string;generation?:string}
type Change={decision:Decision;settings:Settings}
type Send=(change?:Change)=>void

// Controls have their own lifetime: a game may use a different update loop,
// or stop its loop altogether while its result is on screen.
export function useSettings({code,token,table,watchId,generation}:Seat){
  const [settings,show]=useState<Settings>()
  const [error,warn]=useState<{message:string;ended:boolean}>()
  const [busy,lock]=useState(false)
  const send=useRef<Send>(undefined)
  useEffect(()=>{
    const owner=activeBook()
    let disposed=false,ended=false,timer:number,request:AbortController|undefined,writing=false
    const current=()=>!disposed&&owner===activeBook()&&owner?.state.sync!=='expired'
    async function update(change?:Change){
      if(!current()||ended||document.hidden||writing)return
      clearTimeout(timer)
      request?.abort()
      const run=new AbortController()
      request=run
      writing=!!change
      if(writing){lock(true);warn(undefined)}
      try{
        const action=change?{decision:change.decision,room:change.settings.room,
          stamp:change.settings.stamp,round:change.settings.round}:{}
        const value=await playerRequest<Settings>('audience',token,
          {code,table:table??watchId,generation,...action},6500,run.signal)
        if(!current()||run!==request)return
        show(value)
        warn(undefined)
        timer=window.setTimeout(()=>void update(),value.phase==='pending'?850:2200)
      }catch(e){
        if(!current()||run!==request)return
        show(undefined)
        // A read can conflict only if the room number now names a different table.
        const conflict=e instanceof RoomError&&e.code==='conflict'
        ended=e instanceof RoomError&&['missing','denied','replaced','session','update','inviteGone'].includes(e.code)
          ||conflict&&!change
        const message=conflict?change?'設定が変わりました。最新の状態を確認します。':'この部屋は終了しました。':
          e instanceof RoomError?e.message:'観戦設定を確認できません。'
        warn({message,ended})
        if(!ended)timer=window.setTimeout(()=>void update(),change?500:3000)
      }finally{
        if(run===request){
          if(writing&&current())lock(false)
          writing=false
          request=undefined
        }
      }
    }
    function wake(){
      if(document.hidden){
        clearTimeout(timer)
        if(!writing){const read=request;request=undefined;read?.abort()}
      }else void update()
    }
    send.current=update
    void update()
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    return ()=>{
      disposed=true
      clearTimeout(timer)
      request?.abort()
      send.current=undefined
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('online',wake)
    }
  },[code,token,table,watchId,generation])
  return {settings,error,busy,refresh:()=>send.current?.(),
    choose:(decision:Decision)=>{if(settings)send.current?.({decision,settings})}}
}
