import {useCallback,useEffect,useRef,useState} from 'react'
import {activeBook} from '../../lib/player/book'
import {albumClient,AlbumSessionError,messageFor,timeoutMessage} from '../../lib/jigsaw/client'

// One active request per view, including the gap before React commits a disabled button.
export function useAlbumRequest(tag:string){
  const active=useRef<AbortController|null>(null)
  const [waiting,wait]=useState(false)
  const [error,report]=useState('')
  useEffect(()=>()=>{active.current?.abort();active.current=null},[tag])

  const request=useCallback(async function request<T>(
    work:(api:ReturnType<typeof albumClient>)=>Promise<T>,done:(value:T)=>void,generating=false
  ){
    if(active.current)return
    const controller=new AbortController()
    active.current=controller
    const timeout=setTimeout(()=>controller.abort(),generating?105000:20000)
    wait(true)
    report('')
    try{
      const data=await work(albumClient(tag,controller.signal))
      if(active.current===controller&&!controller.signal.aborted)done(data)
    }catch(err){
      if(err instanceof AlbumSessionError){
        const player=activeBook()
        if(player?.state.profile.tag===tag)player.close()
      }
      if(active.current===controller)report(messageFor(err))
    }finally{
      clearTimeout(timeout)
      if(active.current===controller){
        if(controller.signal.aborted)report(timeoutMessage(generating))
        active.current=null
        wait(false)
      }
    }
  },[tag])
  return {waiting,error,request}
}
