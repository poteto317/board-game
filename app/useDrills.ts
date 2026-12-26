import {useEffect,useState} from 'react'
import type {Side} from '../lib/game'
import type {Result} from '../lib/results'
import type {Question} from '../lib/drill/questions'
import {reviewIndex,personalReview,type Index,type MatchCount} from '../lib/training/reviewIndex'
import {watchAnalysis} from './useAnalysis'
import {study} from '../lib/training/study'
import {loadTrack} from '../lib/training/storage'

type Batch={items:Question[];matches:MatchCount[];checked:number;failed:number;steps:number}
const initial:Batch={items:[],matches:[],checked:0,failed:0,steps:0}

// Keep a lightweight index for the lifetime of each immutable record.
// It survives switching games even after the full review cache evicts it.
const indexByResult=new WeakMap<Result,Index>()

// Run at most one historical review at a time. A completed game becomes
// playable immediately, without waiting for the rest of the history.
export type ChosenSeats=ReadonlyMap<string,Side>
export function useDrills(records:Result[],seat?:Side,seats?:ChosenSeats){
  const [batch,set]=useState(initial)
  useEffect(()=>{
    let closed=false,release:(()=>void)|undefined,timer:number
    let index=0,failed=0,items:Question[]=[]
    let matches:MatchCount[]=[]
    function add(r:Result,info:Index){
      const {questions,match}=personalReview(r,info,seats?.get(r.id)??seat)
      items.push(...questions)
      if(match)matches.push(match)
    }
    // Copy each published batch only when adding records, not on each
    // progress tick from the worker.
    function copy(){items=items.slice();matches=matches.slice()}
    function next(){
      release?.()
      if(closed)return
      let record=records[index]
      const prior=index
      if(record&&indexByResult.has(record))copy()
      while(record&&indexByResult.has(record)){
        add(record,indexByResult.get(record)!)
        record=records[++index]
      }
      if(index!==prior)set({items,matches,checked:index,failed,steps:0})
      if(!record)return
      release=watchAnalysis(record,status=>{
        if(closed)return
        if(!status.entries&&!status.failed){
          set({items,matches,checked:index,failed,steps:status.done})
          return
        }
        if(status.entries){
          const info=reviewIndex(status.entries)
          indexByResult.set(record,info)
          copy()
          add(record,info)
        }else failed++
        index++
        set({items,matches,checked:index,failed,steps:0})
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

export function trainingBook(items:Question[]){
  return study(items,q=>({mark:progress(q),track:loadTrack(q.key)}))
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
