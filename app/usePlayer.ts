import {createContext,useEffect,useState,useSyncExternalStore} from 'react'
import {changeName,loadBook,PlayerError,who} from '../lib/player/client'
import {activeBook,openBook,playerState,watchPlayer} from '../lib/player/book'
import type {Identity,Player} from '../lib/player/identity'
import {checkOwner} from '../lib/push/client'
import {chatGPTSignInPath,chatGPTSignOutPath} from '../lib/player/paths'

const preference='banbiyori-player-mode'
const exitEvent='banbiyori-player-exit'
const server=()=>undefined
export const PlayerLocked=createContext(false)
export const usePlayer=()=>useSyncExternalStore(watchPlayer,playerState,server)
export const logoutPath=chatGPTSignOutPath('/?account=out')
export function loginPath(room?:string,friends=false,notifications=false){
  return chatGPTSignInPath('/?account=1'+(friends?'&friends=1'+(notifications?'&notifications=1':''):room&&/^\d{6}$/.test(room)?'&room='+room:''))
}

export function beginExit(){
  // Only an opt-in flag and an invalidation event cross tabs. No ID,
  // token, board, or profile is persisted in the guest storage.
  try{
    localStorage.removeItem(preference)
    localStorage.setItem(exitEvent,String(Date.now()))
  }catch{}
  if(typeof BroadcastChannel!=='undefined'){
    const channel=new BroadcastChannel(exitEvent)
    channel.postMessage('close')
    channel.close()
  }
  activeBook()?.close()
}

export function guestHome(){
  const room=new URL(location.href).searchParams.get('room')
  try{localStorage.removeItem(preference)}catch{}
  location.replace(room&&/^\d{6}$/.test(room)?'/?room='+room:'/')
}

function requested(){
  if(window.Banbiyori)return false
  const mode=new URL(location.href).searchParams.get('account')
  if(mode==='out'){
    try{localStorage.removeItem(preference)}catch{}
    history.replaceState(history.state,'','/')
    return false
  }
  if(mode==='1')return true
  try{return localStorage.getItem(preference)==='on'}catch{return false}
}

type State={page:'setup';start:(name:string)=>Promise<void>}|{page:'boot'|'guest'|'active'|'login'|'unavailable'|'expired'}
function denied(error:unknown){
  return error instanceof PlayerError&&(error.status===401||error.status===403)
}
function signedIn(profile:Player,entries:Awaited<ReturnType<typeof loadBook>>){
  openBook(profile,entries)
  void checkOwner(profile.tag).catch(()=>{})
  try{
    localStorage.setItem(preference,'on')
    const url=new URL(location.href)
    url.searchParams.delete('account')
    history.replaceState(history.state,'',url)
  }catch{}
}

export function usePlayerGate(){
  const [state,setState]=useState<State>({page:'boot'})
  const player=usePlayer()
  useEffect(()=>{
    let alive=true
    // A link can replace the gate while initial sign-up is still in flight.
    async function enter(profile:Player){
      if(!alive)return
      const entries=await loadBook(profile)
      if(!alive)return
      signedIn(profile,entries)
      setState({page:'active'})
    }
    async function boot(){
      if(!requested()){
        if(alive)setState({page:'guest'})
        return
      }
      try{
        const current:Identity=await who()
        if(!alive)return
        if(current.profile)await enter(current.profile)
        else setState({page:'setup',start:async name=>enter(await changeName(current.tag,name,'start'))})
      }catch(error){
        if(alive)setState({page:denied(error)?'login':'unavailable'})
      }
    }
    void boot()
    return ()=>{alive=false}
  },[])
  return player?.sync==='expired'?{page:'expired'} as const:state
}

// The browser may restore an entire page from its back/forward cache.
// Cover private UI (including top-layer dialogs) before suspension, and
// recheck the platform identity before revealing it after a return.
export function useSessionGuard(){
  const [locked,lock]=useState<'checking'|'offline'>()
  const [retry,tryAgain]=useState(0)
  useEffect(()=>{
    const account=activeBook()
    if(!account)return
    let serial=0,open=true
    const html=document.documentElement
    const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(exitEvent)
    function end(){
      if(!open)return
      account!.close()
    }
    function storage(e:StorageEvent){
      if(e.key===exitEvent||!e.key||e.key===preference&&e.newValue!=='on')end()
    }
    function protect(){
      serial++
      html.dataset.playerHidden='true'
      lock('checking')
      void account!.flush()
    }
    async function verify(block:boolean){
      if(!open||document.hidden)return
      const id=++serial
      if(block){
        html.dataset.playerHidden='true'
        lock('checking')
      }
      try{
        const fresh=await who()
        if(!open||id!==serial)return
        if(!fresh.profile||fresh.tag!==account!.state.profile.tag)return end()
        if(fresh.profile.name!==account!.state.profile.name)account!.rename(fresh.profile)
        delete html.dataset.playerHidden
        lock(undefined)
        void account!.flush()
      }catch(error){
        if(!open||id!==serial)return
        if(denied(error))end()
        else if(html.dataset.playerHidden)lock('offline')
      }
    }
    const visibility=()=>{if(document.hidden)protect();else void verify(true)}
    const restore=(e:PageTransitionEvent)=>{if(e.persisted)void verify(true)}
    const online=()=>void verify(!!html.dataset.playerHidden)
    const leaving=(e:BeforeUnloadEvent)=>{
      if(account!.changed()){e.preventDefault();e.returnValue=true}
    }
    if(channel)channel.onmessage=end
    window.addEventListener('storage',storage)
    window.addEventListener('online',online)
    window.addEventListener('pagehide',protect)
    window.addEventListener('pageshow',restore)
    window.addEventListener('beforeunload',leaving)
    document.addEventListener('visibilitychange',visibility)
    const timer=window.setInterval(()=>{if(!document.hidden&&!html.dataset.playerHidden)void verify(false)},60000)
    if(document.hidden)protect()
    else if(retry)void verify(true)
    return ()=>{
      open=false
      channel?.close()
      window.clearInterval(timer)
      window.removeEventListener('storage',storage)
      window.removeEventListener('online',online)
      window.removeEventListener('pagehide',protect)
      window.removeEventListener('pageshow',restore)
      window.removeEventListener('beforeunload',leaving)
      document.removeEventListener('visibilitychange',visibility)
      delete html.dataset.playerHidden
    }
  },[retry])
  return {locked,retry:()=>tryAgain(n=>n+1)}
}
