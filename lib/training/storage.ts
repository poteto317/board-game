import type {Side} from '../game.ts'
import {parseTrack,repair,startTry,type Attempt} from './track.ts'

// No board or player identifier is sent to a service. Local keys have
// the same game, seat and ply identity as the original drill markers.
const details='banbiyori-drill-stats-v1-'
const seats='banbiyori-drill-seat-v1-'
const memory=new Map<string,string>()
function read(key:string){
  if(memory.has(key))return memory.get(key)!
  try{return localStorage.getItem(key)}catch{return null}
}
function write(key:string,value:string){
  try{
    if(value)localStorage.setItem(key,value)
    else localStorage.removeItem(key)
    memory.delete(key)
    return true
  }catch{
    memory.set(key,value)
    return false
  }
}

export function loadTrack(key?:string){
  return key?parseTrack(read(details+key)):undefined
}
export function saveFirst(key:string,answer:Attempt){
  const t=startTry(loadTrack(key),answer,Date.now())
  return {at:t.at,saved:write(details+key,JSON.stringify(t))}
}
export function saveCorrection(key:string,at:number){
  const t=loadTrack(key)
  if(!t)return false
  const next=repair(t,at)
  return next===t||write(details+key,JSON.stringify(next))
}
export function savedSeat(id:string):Side|undefined{
  const value=read(seats+id)
  return value==='0'?0:value==='1'?1:undefined
}
export function setSeat(id:string,seat?:Side){
  return write(seats+id,seat===undefined?'':String(seat))
}
