import {PlayerError,sendEntries} from './client.ts'
import type {Entry,Player} from './identity.ts'

type Sync='saved'|'saving'|'retry'|'conflict'|'expired'
export type PlayerState={profile:Player;sync:Sync}
let book:Book|undefined
const listeners=new Set<()=>void>()
export function watchPlayer(listener:()=>void){
  listeners.add(listener)
  return ()=>{listeners.delete(listener)}
}
export const playerState=()=>book?.state
export const activeBook=()=>book

// One authenticated owner per document. Changing player always requires a
// new navigation. The private map is never backed by guest Web Storage.
export function openBook(profile:Player,entries:Entry[]){
  if(book)throw Error('This document already has an owner')
  book=new Book(profile,entries)
}

export class Book{
  state:PlayerState
  private rows=new Map<string,Entry>()
  private pending=new Map<string,string|null>()
  private lost=new Set<string>()
  private working=false
  private closed=false
  private failures=0
  private timer:ReturnType<typeof setTimeout>|undefined
  constructor(profile:Player,entries:Entry[]){
    this.state={profile,sync:'saved'}
    for(const e of entries)this.rows.set(e.key,e)
  }
  private notify(sync:Sync,profile=this.state.profile){
    if(this.state.sync===sync&&this.state.profile===profile)return
    this.state={profile,sync}
    for(const emit of listeners)emit()
  }
  rename(p:Player){
    if(p.tag===this.state.profile.tag&&!this.closed)this.notify(this.state.sync,p)
  }
  read(key:string){
    return this.pending.has(key)?this.pending.get(key)!:this.rows.get(key)?.value??null
  }
  values(prefix:string){
    const keys=new Set([...this.rows.keys(),...this.pending.keys()])
    return [...keys].flatMap(key=>key.startsWith(prefix)?[this.read(key)]:[])
  }
  write(key:string,value:string|null){
    if(this.closed||this.lost.has(key))return false
    if(this.read(key)===value)return true
    this.pending.set(key,value)
    if(!this.working){
      this.notify('saving')
      queueMicrotask(()=>void this.flush())
    }
    return true
  }
  hasConflict(key:string){
    return this.lost.has(key)
  }
  changed(){
    return this.pending.size!==0
  }
  close(){
    clearTimeout(this.timer)
    this.closed=true
    this.rows.clear()
    this.pending.clear()
    this.notify('expired')
  }
  async flush(){
    if(this.working||this.closed||!this.pending.size)return
    clearTimeout(this.timer)
    this.working=true
    this.notify('saving')
    try{
      while(this.pending.size&&!this.closed){
        const changes:Entry[]=[]
        let length=0
        for(const [key,value] of this.pending){
          const size=value?new TextEncoder().encode(JSON.stringify(value)).length:4
          if(changes.length&&(changes.length>=12||length+size>600000))break
          length+=size
          changes.push({key,value,revision:this.rows.get(key)?.revision??0})
        }
        const saved=await sendEntries(this.state.profile.tag,changes)
        if(this.closed)return
        for(const [index,e] of changes.entries()){
          if(!saved[index]){
            // Do not let a conflicting resumable board prevent a
            // different game or completed record from being saved.
            this.lost.add(e.key)
            this.pending.delete(e.key)
            continue
          }
          this.rows.set(e.key,{...e,revision:e.revision+1})
          if(this.pending.get(e.key)===e.value)this.pending.delete(e.key)
        }
        this.failures=0
      }
      if(!this.closed)this.notify(this.lost.size?'conflict':'saved')
    }catch(error){
      if(this.closed)return
      if(error instanceof PlayerError&&(error.status===401||error.status===403)){
        this.close()
        return
      }
      this.notify('retry')
      this.timer=setTimeout(()=>void this.flush(),Math.min(60000,2000*2**this.failures++))
    }finally{this.working=false}
  }
}
