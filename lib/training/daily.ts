import type {Attempt} from './track.ts'

export const goals=[1,3,5] as const
export type Goal=typeof goals[number]
export type Slot={id:string;first?:Attempt;solved?:true}
export type Day={date:string;goal:Goal;source:string;slots:Slot[]}
export type Journal={goal:Goal;days:Day[]}
export type Credit='solo'|'hint'|'retry'
export const emptyJournal=():Journal=>({goal:3,days:[]})

// Device-local calendar days, including transitions to and from summer time.
export function dayKey(date=new Date()){
  const pad=(n:number)=>String(n).padStart(2,'0')
  return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())
}
export function dayDate(date:string){
  const [year,month,day]=date.split('-').map(Number)
  return new Date(year,month-1,day,12)
}
export function shiftDay(date:string,n:number){
  const d=dayDate(date)
  d.setDate(d.getDate()+n)
  return dayKey(d)
}
export function dayNumber(date:string){
  const d=dayDate(date)
  return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000)
}
export function credit(s:Slot):Credit|undefined{
  if(s.solved)return s.first==='solo'?'solo':s.first==='hint'?'hint':'retry'
}

// A smaller goal must keep completed exercises, even if the player
// chose the last exercise first. Preserve order for the remaining ones.
export function visibleSlots(day:Day){
  const keep=new Set<string>()
  for(const slot of day.slots)if(slot.solved)keep.add(slot.id)
  for(const slot of day.slots)if(slot.first&&keep.size<day.goal)keep.add(slot.id)
  for(const slot of day.slots)if(keep.size<day.goal)keep.add(slot.id)
  return day.slots.filter(s=>keep.has(s.id))
}
export function progress(day:Day){
  const done=day.slots.filter(s=>s.solved).length
  const solo=day.slots.filter(s=>credit(s)==='solo').length
  const left=Math.max(0,day.goal-done)
  return {goal:day.goal,done,solo,left,achieved:left===0}
}
export function answer(day:Day,id:string,outcome:Attempt):Day{
  const entry=visibleSlots(day).find(s=>s.id===id)
  if(!entry||entry.solved)return day
  const correct=outcome==='solo'||outcome==='hint'
  if(entry.first&&!correct)return day
  const next:Slot={id,first:entry.first??outcome,...(correct?{solved:true}:{})}
  return {...day,slots:day.slots.map(s=>s===entry?next:s)}
}

export function keepDay(journal:Journal,day:Day):Journal{
  const rest=journal.days.filter(d=>d.date!==day.date)
  const days=[day,...rest].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,28)
  return {goal:day.goal,days}
}
const validId=(id:string)=>typeof id==='string'&&/^(?:basic-\d{1,3}|[a-f0-9]{32}-[01]-\d{1,9})$/.test(id)
function validSlot(s:Slot){
  if(!s||!validId(s.id)||s.solved!==undefined&&s.solved!==true)return false
  if(s.first===undefined)return !s.solved
  if(s.first==='solo'||s.first==='hint')return !!s.solved
  return s.first==='miss'||s.first==='reveal'
}
function validDay(d:Day){
  return d&&typeof d.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d.date)&&dayKey(dayDate(d.date))===d.date&&
    goals.includes(d.goal)&&typeof d.source==='string'&&d.source.length<100&&
    Array.isArray(d.slots)&&d.slots.length===5&&d.slots.every(validSlot)&&new Set(d.slots.map(s=>s.id)).size===5
}
export function parseJournal(raw:string|null):Journal{
  if(raw)try{
    const value:Journal=JSON.parse(raw)
    if(value&&goals.includes(value.goal)&&Array.isArray(value.days)){
      const seen=new Set<string>()
      const days=value.days.filter(d=>validDay(d)&&!seen.has(d.date)&&seen.add(d.date)).slice(0,28)
      return {goal:value.goal,days}
    }
  }catch{}
  return emptyJournal()
}
