'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {activeBook} from '../lib/player/book'
import {mergeResults,validResult,type Result} from '../lib/results'
import {loadResults,parsePending,pendingPrefix,saveResult} from '../lib/resultStore'

export function useResults(){
  const [rows,setRows]=useState<Result[]>([])
  const [ready,setReady]=useState(false)
  const [volatile,setVolatile]=useState(false)
  const seen=useRef(new Set<string>())
  const add=useCallback((batch:Result[])=>{
    const fresh=batch.filter(r=>!seen.current.has(r.id))
    if(!fresh.length)return
    for(const row of fresh)seen.current.add(row.id)
    setRows(current=>mergeResults(current,fresh))
  },[])
  const record=useCallback((r:Result|null)=>{
    if(!r||!validResult(r)||seen.current.has(r.id))return
    add([r])
    void saveResult(r).then(ok=>{if(!ok)setVolatile(true)})
  },[add])
  useEffect(()=>{
    let active=true
    function reload(){
      void loadResults().then(data=>{
        if(!active)return
        add(data.rows)
        if(!data.readable)setVolatile(true)
        setReady(true)
      })
    }
    function changed(e:StorageEvent){
      if(activeBook()||!e.key?.startsWith(pendingPrefix)||!e.newValue)return
      const r=parsePending(e.newValue)
      if(r&&e.key===pendingPrefix+r.id)add([r])
    }
    function visible(e:PageTransitionEvent){if(e.persisted)reload()}
    window.addEventListener('storage',changed)
    window.addEventListener('pageshow',visible)
    reload()
    return ()=>{
      active=false
      window.removeEventListener('storage',changed)
      window.removeEventListener('pageshow',visible)
    }
  },[add])
  return {rows,ready,volatile,record}
}
