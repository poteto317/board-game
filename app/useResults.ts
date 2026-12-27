'use client'
import {useCallback,useRef,useState} from 'react'
import {activeBook} from '../lib/player/book'
import {mergeResults,type Result} from '../lib/results'
import {loadResults,saveResult} from '../lib/resultStore'

// PlayerGate mounts the game only once the owner's book has been loaded.
export function useResults(){
  const [rows,setRows]=useState(()=>mergeResults([],loadResults().rows))
  const [volatile,setVolatile]=useState(false)
  const [initial]=useState(()=>new Set(rows.map(row=>row.id)))
  const seen=useRef(initial)
  const record=useCallback((r:Result|null)=>{
    if(!activeBook()||!r||seen.current.has(r.id))return
    if(!saveResult(r)){setVolatile(true);return}
    seen.current.add(r.id)
    setRows(current=>mergeResults(current,[r]))
  },[])
  return {rows,volatile,record}
}
