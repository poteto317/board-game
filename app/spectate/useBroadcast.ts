import {useEffect,useState} from 'react'
import type {Broadcast,PublicView} from '../../lib/spectate/view'

type Screen=Broadcast|'loading'|'disconnected'|'closed'

function delay(view:PublicView){
  switch(view.kind){
    case 'tag':return view.board.tick<view.board.limit?140:1300
    case 'hockey':return view.status==='playing'?125:850
    case 'speed':return view.phase==='over'?1000:300
    case 'memory':return view.outcome?1000:330
    case 'billiards':case 'bowling':return view.outcome?1000:450
    default:return 1000
  }
}

export function useBroadcast(access:string){
  const [screen,show]=useState<Screen>('loading')
  useEffect(()=>{
    let stopped=false,timer:number,active:AbortController|undefined
    function cancel(){
      clearTimeout(timer)
      const last=active
      active=undefined
      last?.abort()
    }
    function close(){
      stopped=true
      cancel()
      show('closed')
    }
    async function read(){
      if(stopped||document.hidden||active)return
      clearTimeout(timer)
      if(!/^[0-9a-f]{32}$/.test(access))return close()
      const controller=new AbortController()
      active=controller
      const timeout=setTimeout(()=>controller.abort(),5500)
      try{
        const res=await fetch('/api/room',{method:'POST',credentials:'omit',cache:'no-store',
          signal:controller.signal,headers:{'Content-Type':'application/json'},
          body:JSON.stringify({op:'watch',access})})
        if(active!==controller)return
        if([400,401,403,404,410].includes(res.status))return close()
        if(!res.ok)throw new Error()
        const data:Broadcast=await res.json()
        if(active!==controller)return
        if(!data?.view?.kind)throw new Error()
        show(data)
        timer=window.setTimeout(read,delay(data.view))
      }catch{
        if(active!==controller)return
        show('disconnected')
        timer=window.setTimeout(read,2300)
      }finally{
        clearTimeout(timeout)
        if(active===controller)active=undefined
      }
    }
    function hide(){
      if(stopped)return
      cancel()
      show('loading')
    }
    function offline(){
      if(stopped)return
      cancel()
      show('disconnected')
    }
    function wake(){if(document.hidden)hide();else void read()}
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',wake)
    window.addEventListener('offline',offline)
    window.addEventListener('online',wake)
    void read()
    return ()=>{
      stopped=true
      cancel()
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',wake)
      window.removeEventListener('offline',offline)
      window.removeEventListener('online',wake)
    }
  },[access])
  return screen
}
