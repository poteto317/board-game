import {activeBook} from '../player/book.ts'
import {games,type Kind} from '../game.ts'
import {read,temporary,write} from './cache.ts'
import {answer,dayKey,keepDay,parseJournal,type Day,type Goal} from './daily.ts'
import type {Attempt} from './track.ts'

const prefix='banbiyori-drill-daily-v1-'
const lastPlayed=prefix+'last'
const eventName='banbiyori-daily-change'
export const volatileMenu=(kind:Kind)=>temporary(prefix+kind)
export const dailyData=(kind:Kind)=>read(prefix+kind)
export const journalFor=(kind:Kind)=>parseJournal(dailyData(kind))
export function lastDailyGame(){
  const value=read(lastPlayed)
  return games.find(k=>k===value)
}
export const lastWasMahjong=()=>read(lastPlayed)==='mahjong'
export const markMahjongDaily=()=>save(lastPlayed,'mahjong')
export function changedDaily(){
  if(typeof window!=='undefined')window.dispatchEvent(new Event(eventName))
}
function save(key:string,value:string){
  const changed=read(key)!==value
  if(!changed&&!temporary(key))return true
  const saved=write(key,value)
  if(changed||saved)changedDaily()
  return saved
}
export function watchDaily(refresh:()=>void){
  const changed=(event:StorageEvent)=>{
    if(!activeBook()&&(!event.key||event.key.startsWith(prefix)||event.key==='banbiyori-mj-v1-study'))refresh()
  }
  window.addEventListener('storage',changed)
  window.addEventListener(eventName,refresh)
  window.addEventListener('pageshow',refresh)
  return ()=>{
    window.removeEventListener('storage',changed)
    window.removeEventListener(eventName,refresh)
    window.removeEventListener('pageshow',refresh)
  }
}

// Save references once the entire personal history has been indexed.
// Another tab may already have solved a question since this view rendered.
export function storeMenu(kind:Kind,day:Day,goal?:Goal){
  if(day.date!==dayKey())return false
  const journal=journalFor(kind)
  const existing=journal.days.find(d=>d.date===day.date)
  const slots=day.slots.map(s=>existing?.slots.find(e=>e.id===s.id&&e.first)??s)
  const current={...day,slots,goal:goal??existing?.goal??day.goal}
  const next=keepDay(journal,current)
  const saved=save(prefix+kind,JSON.stringify(next))
  if(lastDailyGame()!==kind)save(lastPlayed,kind)
  return saved
}

// A personal problem can also be solved from a normal drill or the
// improvement graph. Count a scheduled problem once across all entry points.
export function dailyAnswer(kind:Kind,id:string,outcome:Attempt,scheduled?:string){
  const date=dayKey()
  if(scheduled&&scheduled!==date)return false
  const journal=journalFor(kind)
  const today=journal.days.find(d=>d.date===date)
  if(!today)return true
  const next=answer(today,id,outcome)
  if(next===today)return true
  return save(prefix+kind,JSON.stringify(keepDay(journal,next)))
}
