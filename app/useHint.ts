import {useEffect,useState} from 'react'
import type {Position} from '../lib/game'
import {hintLine,type Hint} from '../lib/hint/types'

type Request={pos:Position;result?:Hint;error?:boolean}
const saved=new WeakMap<Position,Hint>()

// The hint computation is independent of the opponent's worker. It reads
// a position and returns advice only. There is no path into move() here.
function requestHint(pos:Position,done:(value:Request)=>void){
  let worker:Worker|undefined,timer:number|undefined,closed=false,local=false
  function stop(){
    worker?.terminate()
    worker=undefined
    window.clearTimeout(timer)
  }
  function cancel(){closed=true;stop()}
  function receive(result:Hint){
    if(closed)return
    if(!result.goal||!result.reason)throw Error('Incomplete hint')
    hintLine(pos,result)
    saved.set(pos,result)
    cancel()
    done({pos,result})
  }
  async function fallback(){
    if(local||closed)return
    stop()
    local=true
    try{
      const {suggest}=await import('../lib/hint/suggest')
      if(!closed)receive(suggest(pos))
    }catch{
      if(!closed){cancel();done({pos,error:true})}
    }
  }
  try{
    worker=new Worker('/hint-v1.js',{name:'banbiyori-hint'})
    worker.onmessage=e=>{
      if(local||closed)return
      try{receive(e.data)}catch{void fallback()}
    }
    worker.onerror=e=>{e.preventDefault();void fallback()}
    worker.onmessageerror=fallback
    worker.postMessage(pos)
    timer=window.setTimeout(fallback,6000)
  }catch{void fallback()}
  return cancel
}

export function useHint(pos:Position,enabled:boolean){
  const [request,set]=useState<Request>()
  // The same ply number can occur in a different variation after undo.
  // Only the exact, immutable position which started a request may show it.
  const current=enabled&&request?.pos===pos?request:undefined
  // Forget a dismissed turn even if undo later restores the same object.
  if(request&&!current)set(undefined)
  useEffect(()=>{
    if(!current||current.result||current.error)return
    return requestHint(current.pos,value=>set(active=>active===current?value:active))
  },[current])
  const ask=()=>{if(enabled)set({pos,result:saved.get(pos)})}
  const hide=()=>set(undefined)
  return {current,ask,hide}
}
