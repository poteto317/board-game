import type {Action,Position} from '../lib/game'
import {isMethod,type Decision} from '../lib/cpu/decision'
import {strategyId,strengthOf} from '../lib/cpu/opponent'
import {localTurn,type Local} from '../lib/local'

// Give every turn its own worker. Cancelling a game, pausing to read
// the rules or undoing a move also cancels its pending calculation.
export function startThinking(t:Local,commit:(result:Local)=>void,fail:()=>void){
  const pos:Position=t.pos,{level}=t.cpu!,strength=strengthOf(t.cpu!),strategy=strategyId(strength)
  const start=performance.now()
  let worker:Worker|undefined,finished=false,cancelled=false,fallback=false
  let timer:number|undefined,watch:number|undefined
  const stop=()=>{worker?.terminate();worker=undefined;window.clearTimeout(watch)}
  function receive(data:Action|Decision){
    if(finished||cancelled)return
    const decision='move' in data?data:undefined
    if(t.coach&&(!decision||!isMethod(pos.kind,decision.method)))throw new Error('Missing CPU decision')
    const result=localTurn(t,'move' in data?data.move:data,true,t.coach?decision?.method:undefined,t.coach?decision?.reply:undefined)
    finished=true
    stop()
    timer=window.setTimeout(()=>{if(!cancelled)commit(result)},Math.max(0,460-(performance.now()-start)))
  }
  async function onFailure(){
    if(finished||cancelled||fallback)return
    stop()
    fallback=true
    // Older WebViews and restrictive browser settings can disable workers.
    try{
      const {decide}=await import('../lib/cpu/engine')
      if(!cancelled)receive(decide(pos,level,{...strength,time:level==='hard'?180:75}))
    }catch{if(!cancelled)fail()}
  }
  try{
    worker=new Worker('/cpu-v1.js',{name:'banbiyori-'+pos.kind})
    worker.onmessage=e=>{
      if(fallback)return
      // A cached worker from an earlier release may ignore a new strategy
      // and return a perfectly legal move using only the legacy category.
      if(strategy&&strategyId(e.data??{})!==strategy){void onFailure();return}
      try{receive(strategy?e.data.decision:e.data)}catch{void onFailure()}
    }
    worker.onmessageerror=onFailure
    worker.onerror=e=>{e.preventDefault();void onFailure()}
    worker.postMessage({pos,...strength,coach:!!t.coach})
    watch=window.setTimeout(onFailure,4500)
  }catch{void onFailure()}
  return ()=>{cancelled=true;stop();window.clearTimeout(timer)}
}
