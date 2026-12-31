import {useSyncExternalStore} from 'react'
import {activeBook} from '../../lib/player/book'

const prefix='#watch='
const changed='banbiyori-watch-exit'
export const spectatorLink=(key:string)=>location.origin+'/'+prefix+key

function keyFromLocation(){
  if(location.protocol==='file:'||!location.hash.startsWith(prefix))return null
  return location.hash.slice(prefix.length)
}

// A signed-in Book belongs to its document. Keep the session guard in
// place through beforeunload, and never reveal that Book on spectator exit.
// Guests can switch in place so they keep their in-memory ticket.
function current(){return activeBook()?null:keyFromLocation()}

function subscribe(update:()=>void){
  function navigate(){
    if(keyFromLocation()!==null&&activeBook())location.reload()
    else update()
  }
  window.addEventListener('hashchange',navigate)
  window.addEventListener('pageshow',navigate)
  window.addEventListener(changed,update)
  return ()=>{
    window.removeEventListener('hashchange',navigate)
    window.removeEventListener('pageshow',navigate)
    window.removeEventListener(changed,update)
  }
}

// The server never sees the fragment. Decide which screen to mount before
// running player sign-in, automatic re-entry, notifications or guest cleanup.
export const useWatchLink=()=>useSyncExternalStore(subscribe,current,()=>undefined)

export function exitWatch(){
  // Never execute an account action or follow an invite appended to a link.
  history.replaceState(history.state,'','/')
  window.dispatchEvent(new Event(changed))
}
