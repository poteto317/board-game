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

class Queue{
  pending=new Map<string,string|null>()
  working=false
  failures=0
  timer?:ReturnType<typeof setTimeout>
  clear(){
    clearTimeout(this.timer)
    this.pending.clear()
  }
  batch(rows:Map<string,Entry>,single:boolean){
    const changes:Entry[]=[]
    let length=0
    for(const [key,value] of this.pending){
      const size=value?new TextEncoder().encode(JSON.stringify(value)).length:4
      if(changes.length&&(changes.length>=12||length+size>600000))break
      length+=size
      changes.push({key,value,revision:rows.get(key)?.revision??0})
      if(single)break
    }
    return changes
  }
}

export class Book{
  state:PlayerState
  private rows=new Map<string,Entry>()
  private records=new Queue()
  private details=new Queue()
  private lost=new Set<string>()
  private closed=false
  constructor(profile:Player,entries:Entry[]){
    this.state={profile,sync:'saved'}
    for(const e of entries)this.rows.set(e.key,e)
  }
  private notify(profile=this.state.profile,refresh=false){
    const waiting=this.records.timer!==undefined||this.details.timer!==undefined
    const sync:Sync=this.closed?'expired':waiting?'retry':this.changed()?'saving':this.lost.size?'conflict':'saved'
    if(!refresh&&this.state.sync===sync&&this.state.profile===profile)return
    this.state={profile,sync}
    for(const emit of listeners)emit()
  }
  rename(p:Player){
    if(p.tag===this.state.profile.tag&&!this.closed)this.notify(p)
  }
  read(key:string){
    for(const q of [this.records,this.details])if(q.pending.has(key))return q.pending.get(key)!
    return this.rows.get(key)?.value??null
  }
  values(prefix:string){
    const keys=new Set([...this.rows.keys(),...this.records.pending.keys(),...this.details.pending.keys()])
    return [...keys].flatMap(key=>key.startsWith(prefix)?[this.read(key)]:[])
  }
  write(key:string,value:string|null,mode:'record'|'detail'='record'){
    if(this.closed||this.lost.has(key))return false
    if(this.read(key)===value)return true
    const q=this.details.pending.has(key)||mode==='detail'&&!this.records.pending.has(key)?this.details:this.records
    q.pending.set(key,value)
    if(!q.working){
      this.notify()
      queueMicrotask(()=>void this.flush(false))
    }
    return true
  }
  hasConflict(key:string){
    return this.lost.has(key)
  }
  changed(key?:string){
    const a=this.records.pending,b=this.details.pending
    return key===undefined?a.size+b.size!==0:a.has(key)||b.has(key)
  }
  close(){
    this.closed=true
    this.rows.clear()
    this.records.clear()
    this.details.clear()
    this.notify()
  }
  // A replay must follow its score. Once its upload starts, a new score or
  // room change can still be committed without waiting for the large body.
  async flush(force=true){
    await this.drain(this.records,force)
    if(!this.records.pending.size)await this.drain(this.details,force)
  }
  private async drain(q:Queue,force:boolean){
    if(q.working||this.closed||!q.pending.size||(!force&&q.timer!==undefined))return
    clearTimeout(q.timer)
    q.timer=undefined
    q.working=true
    this.notify()
    const single=q===this.details
    try{
      while(q.pending.size&&!this.closed&&(!single||!this.records.pending.size)){
        const changes=q.batch(this.rows,single)
        const saved=await sendEntries(this.state.profile.tag,changes,single)
        if(this.closed)return
        for(const [index,e] of changes.entries()){
          if(!saved[index]){
            // Do not let a conflicting resumable board prevent a
            // different game or completed record from being saved.
            this.lost.add(e.key)
            q.pending.delete(e.key)
            continue
          }
          this.rows.set(e.key,{...e,revision:e.revision+1})
          if(q.pending.get(e.key)===e.value)q.pending.delete(e.key)
        }
        q.failures=0
      }
    }catch(error){
      if(this.closed)return
      if(error instanceof PlayerError&&(error.status===401||error.status===403)){
        this.close()
        return
      }
      q.timer=setTimeout(()=>{
        q.timer=undefined
        void this.flush(false)
      },Math.min(60000,2000*2**q.failures++))
    }finally{
      q.working=false
      // One row may have finished even if a different row is still saving.
      if(!this.closed)this.notify(this.state.profile,true)
    }
  }
}
