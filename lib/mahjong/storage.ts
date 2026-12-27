import type {Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import {changedDaily} from '../training/dailyStore.ts'
import type {Summary} from '../results.ts'
import {read,write} from '../training/cache.ts'
import {place} from './match.ts'
import {seats,type Seat} from './model.ts'
import {pack,restore,type LocalMode,type MahjongRecord,type Session} from './session.ts'
import {emptyStudy,type Study} from './study.ts'
import {readAll} from './record.ts'
import {checkRecord,recoverStudy,validMahjongRecord,validPacked,validStudy,storageKey} from './validation.ts'

export {storageKey}

export function save(s:Session){
  if(!activeBook())return false
  const data=pack(s)
  if(!validPacked(data))return false
  const key=storageKey(s.mode),text=JSON.stringify(data)
  return text.length<=262144&&write(key,text)
}
export const savedVersion=(mode:LocalMode)=>activeBook()?.read(storageKey(mode))??null

export function loadSession(mode:LocalMode){
  try{
    const raw=savedVersion(mode)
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
  const player=activeBook()
  if(!player)return true
  const key=storageKey(s.mode)
  try{
    const raw=player.read(key)
    return !raw||JSON.parse(raw)?.id!==s.id||player.write(key,null)
  }catch{return false}
}

// A final poll may be repeated. Never overwrite a submitted result.
export function archive(r:MahjongRecord){
  const player=activeBook()
  if(!player||!validMahjongRecord(r))return false
  const key=storageKey('result-'+r.id)
  const previous=player.read(key)
  if(previous!==null){
    try{
      const saved=JSON.parse(previous)
      return validMahjongRecord(saved)&&saved.id===r.id
    }catch{return false}
  }
  const text=JSON.stringify(r)
  return text.length<=262144&&player.write(key,text)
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
  const book=activeBook()
  if(!book)return []
  const rows:MahjongRecord[]=[]
  for(const raw of book.values(storageKey('result-'))){
    if(raw){
      const r=yield* readRecord(raw)
      if(r)rows.push(r)
    }
    yield
  }
  return rows.sort((a,b)=>b.at-a.at)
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
export const studyData=()=>read(studyKey)
export function readStudy(raw:string|null=studyData()):Study{
  try{
    return recoverStudy(JSON.parse(raw??'null'))
  }catch{}
  return emptyStudy()
}
export function writeStudy(data:Study){
  if(!validStudy(data))return false
  const saved=write(studyKey,JSON.stringify(data))
  changedDaily()
  return saved
}
