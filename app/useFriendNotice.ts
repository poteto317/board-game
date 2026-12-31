import {useEffect} from 'react'

// The worker can see the URL that opened this document, but navigation
// between a game and a spectator link can happen in the same document.
export function useFriendNotice(open?:()=>void){
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return
    function receive(event:MessageEvent){
      if(event.origin!==location.origin)return
      if(event.data?.type==='banbiyori-can-open-friends'){
        const port=event.ports[0]
        port?.postMessage(!!open)
        port?.close()
      }else if(event.data?.type==='banbiyori-open-friends'&&!event.data.test)open?.()
    }
    navigator.serviceWorker.addEventListener('message',receive)
    return ()=>navigator.serviceWorker.removeEventListener('message',receive)
  },[open])
}
