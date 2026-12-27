import {useEffect,useState} from 'react'
import {activeBook} from '../lib/player/book'
import type {Result} from '../lib/results'
import type {Entry} from '../lib/review/types'

type Progress={done:number;entries?:Entry[];failed?:boolean}
type Job={
  state:Progress
  listeners:Set<(p:Progress)=>void>
  cancel:()=>void
}

// The end screen and viewer share one worker. Only the compact comments
// for recent records stay in memory. Positions always come from the record.
const tasks=new Map<string,Job>()
const recent=new Map<string,Entry[]>()
const currentGame=new WeakMap<Result,Entry[]>()
function cachedEntries(r:Result){
  return activeBook()?recent.get(r.id):currentGame.get(r)
}
const idle={done:0}

function run(r:Result,job:Job){
  let worker:Worker|undefined,timer:number|undefined,closed=false,local=false
  function clean(){
    window.clearTimeout(timer)
    worker?.terminate()
    worker=undefined
  }
  job.cancel=()=>{closed=true;clean()}
  function update(state:Progress){
    if(closed)return
    job.state=state
    if(state.entries||state.failed){
      clean()
      if(state.entries&&!activeBook())currentGame.set(r,state.entries)
      else if(state.entries){
        recent.set(r.id,state.entries)
        if(recent.size>12)recent.delete(recent.keys().next().value!)
      }
    }
    for(const notify of job.listeners)notify(state)
  }
  // Some embedded browsers block workers. Yield between slices and
  // honour cancellation there, too, so closing the board stays responsive.
  async function fallback(){
    if(local||closed)return
    local=true
    clean()
    try{
      const {analyze}=await import('../lib/review/analyze')
      if(closed)return
      const steps=analyze(r),entries:Entry[]=[]
      function chunk(){
        if(closed)return
        try{
          const start=performance.now()
          do{
            const step=steps.next()
            if(step.done){update({done:entries.length,entries});return}
            entries.push(step.value)
          }while(performance.now()-start<12)
          update({done:entries.length})
          timer=window.setTimeout(chunk,10)
        }catch{update({done:0,failed:true})}
      }
      timer=window.setTimeout(chunk,10)
    }catch{update({done:0,failed:true})}
  }
  try{
    worker=new Worker('/review-v1.js',{name:'banbiyori-review'})
    worker.onmessage=({data}:MessageEvent<Progress>)=>{
      if(local||closed)return
      window.clearTimeout(timer)
      if(!Number.isInteger(data?.done)){void fallback();return}
      if(!data.entries)timer=window.setTimeout(fallback,12000)
      update(data)
    }
    worker.onmessageerror=fallback
    worker.onerror=e=>{e.preventDefault();void fallback()}
    worker.postMessage(r)
    timer=window.setTimeout(fallback,12000)
  }catch{void fallback()}
}

// Share a running analysis between the end screen, viewer and drill list.
export function watchAnalysis(r:Result,notify:(value:Progress)=>void){
  const cached=cachedEntries(r)
  if(cached){
    notify({entries:cached,done:cached.length})
    return ()=>{}
  }
  let job=tasks.get(r.id)
  if(!job){
    job={listeners:new Set(),state:idle,cancel:()=>{}}
    tasks.set(r.id,job)
    run(r,job)
  }
  const current=job
  current.listeners.add(notify)
  notify(current.state)
  return ()=>{
    current.listeners.delete(notify)
    if(current.listeners.size)return
    current.cancel()
    tasks.delete(r.id)
  }
}

function restartAnalysis(r?:Result){
  if(!r)return
  const job=tasks.get(r.id)
  if(!job||!job.state.failed)return
  job.cancel()
  job.state=idle
  for(const fn of job.listeners)fn(idle)
  run(r,job)
}

export function useAnalysis(r?:Result){
  const [snapshot,set]=useState<{id:string;value:Progress}>()
  useEffect(()=>{
    if(!r||cachedEntries(r))return
    const notify=(value:Progress)=>set({id:r.id,value})
    return watchAnalysis(r,notify)
  },[r])
  const retry=()=>restartAnalysis(r)
  const cached=r&&cachedEntries(r)
  const state:Progress=cached?{entries:cached,done:cached.length}:r&&snapshot?.id===r.id?snapshot.value:idle
  return {...state,retry}
}
