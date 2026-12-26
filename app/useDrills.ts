import {useEffect,useState} from 'react'
import type {Side} from '../lib/game'
import type {Result} from '../lib/results'
import {collect,type Question} from '../lib/drill/questions'
import {flagged,type Entry} from '../lib/review/types'
import {watchAnalysis} from './useAnalysis'

type Batch={items:Question[];checked:number;failed:number;steps:number}
const initial:Batch={items:[],checked:0,failed:0,steps:0}

// Keep a lightweight index for the lifetime of each immutable record.
// It survives switching games even after the full review cache evicts it.
const indexByResult=new WeakMap<Result,Entry[]>()

// Run at most one historical review at a time. A completed game becomes
// playable immediately, without waiting for the rest of the history.
export type ChosenSeats=ReadonlyMap<string,Side>
export function useDrills(records:Result[],seat?:Side,seats?:ChosenSeats){
  const [batch,set]=useState(initial)
  useEffect(()=>{
    let closed=false,release:(()=>void)|undefined,timer:number
    let index=0,failed=0,items:Question[]=[]
    const chosen=(r:Result)=>seats?.get(r.id)??seat
    function next(){
      release?.()
      if(closed)return
      let record=records[index]
      const prior=index
      if(record&&indexByResult.has(record))items=items.slice()
      while(record&&indexByResult.has(record)){
        items.push(...collect(record,indexByResult.get(record)!,chosen(record)))
        record=records[++index]
      }
      if(index!==prior)set({items,checked:index,failed,steps:0})
      if(!record)return
      release=watchAnalysis(record,status=>{
        if(closed)return
        if(!status.entries&&!status.failed){
          set({items,checked:index,failed,steps:status.done})
          return
        }
        if(status.entries){
          const flaggedMoves=status.entries.filter(flagged)
          indexByResult.set(record,flaggedMoves)
          items=items.concat(collect(record,flaggedMoves,chosen(record)))
        }else failed++
        index++
        set({items,checked:index,failed,steps:0})
        timer=window.setTimeout(next,35)
      })
    }
    timer=window.setTimeout(next,0)
    return ()=>{closed=true;window.clearTimeout(timer);release?.()}
  },[records,seat,seats])
  return {...batch,busy:batch.checked<records.length}
}

type Mark='solved'|'review'
const prefix='banbiyori-drill-v1-'
const temporary=new Map<string,Mark>()
export function progress(q:Question){
  if(!q.key)return
  const k=prefix+q.key
  let status:string|null|undefined=temporary.get(k)
  try{status??=localStorage.getItem(k)}catch{}
  if(status==='solved'||status==='review')return status
}

// Only a small personal progress marker is written. Exercises never call
// the table's move, result, online or suspended-game APIs.
export function remember(q:Question,mark:Mark){
  if(!q.key||progress(q)==='solved')return true
  const k=prefix+q.key
  try{
    localStorage.setItem(k,mark)
    temporary.delete(k)
    return true
  }catch{
    temporary.set(k,mark)
    return false
  }
}
