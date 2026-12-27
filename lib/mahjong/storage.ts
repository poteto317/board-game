import type {Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import {changedDaily} from '../training/dailyStore.ts'
import type {Summary} from '../results.ts'
import {currentTemporary,read,readPersisted,removeMatching,temporary,write} from '../training/cache.ts'
import {place} from './match.ts'
import {seats,type Seat} from './model.ts'
import {pack,restore,type LocalMode,type MahjongRecord,type Session} from './session.ts'
import {emptyStudy,mergeStudy,type Study} from './study.ts'
import {readAll} from './record.ts'
import {checkRecord,recoverStudy,validMahjongRecord,validPacked,validStudy,storageKey} from './validation.ts'

export {storageKey}

export function save(s:Session){
  const data=pack(s)
  if(!validPacked(data))return false
  const key=storageKey(s.mode),text=JSON.stringify(data)
  return text.length<=262144&&write(key,text)
}
export const savedVersion=(mode:LocalMode)=>readPersisted(storageKey(mode))
export const temporarySession=(mode:LocalMode)=>currentTemporary(storageKey(mode))

export function loadSession(mode:LocalMode){
  try{
    const raw=temporarySession(mode)?read(storageKey(mode)):savedVersion(mode)
    const data=JSON.parse(raw??'null')
    if(data?.mode!==mode||typeof data.id!=='string')return null
    const finished=read(storageKey('result-'+data.id))
    if(finished){
      const result=readAll(readRecord(finished))
      if(result?.id===data.id)return null
    }
    return restore(data)
  }catch{return null}
}
export function clearSession(s:Session){
  return removeMatching(storageKey(s.mode),raw=>JSON.parse(raw)?.id===s.id)
}

// Stage a failed guest write only in this document, never in another player's
// book. A repeated final poll must not create a second row or change its date.
const pending=new Map<string,MahjongRecord>()
export function archive(r:MahjongRecord){
  if(!validMahjongRecord(r))return false
  const key=storageKey('result-'+r.id)
  const previous=read(key)
  if(previous&&!temporary(key)){
    try{
      const saved=JSON.parse(previous)
      if(validMahjongRecord(saved)&&saved.id===r.id)return true
    }catch{}
    // Submitted account results are immutable. A corrupted guest row
    // can be repaired using the completed round still held in memory.
    if(activeBook())return false
  }
  const text=JSON.stringify(r)
  const ok=text.length<=262144&&write(key,text)
  if(!activeBook()){
    if(!ok)pending.set(r.id,r)
    else pending.delete(r.id)
  }
  return ok
}
// Results are immutable. Cache verified JSON strings on this client to
// avoid replaying all previous matches whenever a panel is reopened.
const checked=new Set<string>()
function* readRecord(raw:string):Generator<void,MahjongRecord|null>{
  try{
    const value=JSON.parse(raw) as MahjongRecord
    if(checked.has(raw))return value
    if(!(yield* checkRecord(value)))return null
    // Do not evict the entire hot set when a history spans more than 128 games.
    if(checked.size<128)checked.add(raw)
    return value
  }catch{return null}
}
export function* recordReader():Generator<void,MahjongRecord[]>{
  const prefix=storageKey('result-'),book=activeBook()
  const rows=new Map<string,MahjongRecord>(book?[]:pending)
  function* load(raw:string|null,key?:string){
    if(raw){
      const r=yield* readRecord(raw)
      if(r&&(!key||key===prefix+r.id))rows.set(r.id,r)
    }
    yield
  }
  if(book){
    for(const value of book.values(prefix))yield* load(value)
  }else try{
    const keys:string[]=[]
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(key?.startsWith(prefix))keys.push(key)
    }
    for(const key of keys){
      if(activeBook())return []
      yield* load(read(key),key)
    }
  }catch{}
  return Array.from(rows.values()).sort((a,b)=>b.at-a.at)
}

export function recordSeat(r:MahjongRecord):Seat{
  if(r.mode!=='shared')return r.seat
  const seat=Number(read(storageKey('seat-'+r.id)))
  return seats.includes(seat as Seat)&&seat<r.people?seat as Seat:r.seat
}
export function chooseSeat(r:MahjongRecord,seat:Seat){
  return r.mode==='shared'&&seat<r.people&&write(storageKey('seat-'+r.id),String(seat))
}
export type Group='all'|'cpu'|'shared'|'practice'|'online'
export function inGroup(r:MahjongRecord,group:Group){
  return group==='all'||group===r.mode||group==='practice'&&r.mode==='coach'
}
export function summarize(records:MahjongRecord[],group:Group,level?:Level,shared?:Seat):Summary{
  let wins=0,losses=0,draws=0
  for(const r of records){
    if(!inGroup(r,group)||level&&r.level!==level)continue
    const seat=r.mode==='shared'?shared??recordSeat(r):r.seat
    const {outcome}=place(r.points,seat,r.quit)
    if(outcome==='win')wins++
    else if(outcome==='loss')losses++
    else draws++
  }
  return {wins,losses,draws,played:wins+losses+draws,rate:wins+losses?wins/(wins+losses):null}
}
const studyKey=storageKey('study')
function updatedStudy(){
  if(activeBook()||!temporary(studyKey)||currentTemporary(studyKey))return null
  const newer=readPersisted(studyKey)
  return newer?readStudy(newer):null
}
export function studyData(){
  const raw=read(studyKey),newer=updatedStudy()
  return newer&&raw?JSON.stringify(mergeStudy(newer,readStudy(raw))):raw
}
export function readStudy(raw:string|null=studyData()):Study{
  try{
    return recoverStudy(JSON.parse(raw??'null'))
  }catch{}
  return emptyStudy()
}
export function writeStudy(data:Study){
  if(!validStudy(data))return false
  const newer=updatedStudy()
  const saved=write(studyKey,JSON.stringify(newer?mergeStudy(data,newer):data))
  changedDaily()
  return saved
}
