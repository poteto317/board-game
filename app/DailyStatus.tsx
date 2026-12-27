import {useMemo,useSyncExternalStore} from 'react'
import {lastWasMahjong,watchDaily} from '../lib/training/dailyStore'
import {readStudy,studyData} from '../lib/mahjong/storage'
import {CalendarDays,Check,CheckCircle2,Sun} from 'lucide-react'
import {games,titles,type Kind} from '../lib/game'
import {eligible} from '../lib/drill/questions'
import {credit,dayDate,progress,shiftDay,type Day,type Journal,type Slot} from '../lib/training/daily'
import type {Question} from '../lib/drill/questions'
import {useJournal,useLastGame,useToday} from './useDaily'
import type {useTable} from './useTable'

const days='日月火水木金土'
export function dateLabel(date:string){
  const d=dayDate(date)
  return (d.getMonth()+1)+'月'+d.getDate()+'日（'+days[d.getDay()]+'）'
}
function useCount(kind:Kind,date:string){
  const journal=useJournal(kind)
  return count(journal,date)
}
function count(journal:Journal,date:string){
  const day=journal.days.find(d=>d.date===date)
  return day?progress(day):{done:0,goal:journal.goal,achieved:false}
}
function useMahjongCount(date:string){
  const raw=useSyncExternalStore(watchDaily,studyData,()=>null)
  return useMemo(()=>count(readStudy(raw),date),[date,raw])
}
export function MahjongBadge({date}:{date:string}){
  return <Badge status={useMahjongCount(date)}/>
}
export function DailyShortcut({t}:{t:ReturnType<typeof useTable>}){
  const date=useToday()
  const mahjong=useSyncExternalStore(watchDaily,lastWasMahjong,()=>false)
  const classic=useLastGame()??t.results.rows.find(r=>r.mode!=='shared'&&eligible(r))?.kind??t.results.rows.find(eligible)?.kind??games[0]
  const mj=useMahjongCount(date),other=useCount(classic,date)
  const kind=mahjong?'mahjong':classic
  const {goal,done,achieved}=mahjong?mj:other
  return <button className={'daily-open'+(achieved?' finished':'')} disabled={t.busy}
    onClick={()=>t.show(mahjong?'mj-daily':'daily')} aria-label={'今日の練習　'+titles[kind]+'　'+done+'問正解　目標'+goal+'問'+(achieved?'達成':'')}>
    {achieved?<CheckCircle2 size={20}/>:<Sun size={21}/>}今日の練習
    <span className="daily-short-detail"><span>{titles[kind]}</span><b>{achieved?'達成':done+' / '+goal+'問'}</b></span>
  </button>
}
export function DailyBadge({kind,date}:{kind:Kind;date:string}){
  return <Badge status={useCount(kind,date)}/>
}
function Badge({status}:{status:ReturnType<typeof count>}){
  const {goal,done,achieved}=status
  return <small className={'daily-badge'+(achieved?' complete':'')}>
    {achieved?<><Check size={14}/>達成</>:done+' / '+goal}
  </small>
}

export type Schedule={day:Day;ids:Map<Question,string>}
export function resultName(slot:Slot){
  const state=credit(slot)
  if(state==='solo')return '自力正解'
  if(state==='hint')return 'ヒントで正解'
  if(state==='retry')return '解き直しで正解'
  return slot.first?'再挑戦':'未挑戦'
}
export function DailyFeedback({day,id}:{day:Day;id?:string}){
  const p=progress(day)
  const slot=day.slots.find(s=>s.id===id)
  return <div className={'daily-feedback'+(p.achieved?' complete':'')} role="status">
    {p.achieved?<CheckCircle2 size={17}/>:<CalendarDays size={17}/>}
    <b>{p.achieved?'今日の目標達成！':'今日の正解 '+p.done+' / '+p.goal+'問'}</b>
    <span>{slot&&!slot.solved?'正解で1問クリア':slot?resultName(slot):'自力正解 '+p.solo+'問'}</span>
  </div>
}

export function Week({journal,day}:{journal:Journal;day:Day}){
  const dates=Array.from({length:7},(_,i)=>shiftDay(day.date,i-6))
  const week=dates.map(date=>date===day.date?day:journal.days.find(d=>d.date===date))
  return <section className="daily-week" aria-label="直近7日間の達成状況">
    <h3>直近7日間<span>{week.filter(d=>d&&progress(d).achieved).length}日達成</span></h3>
    <div>{dates.map((date,i)=>{
      const d=week[i],p=d?progress(d):undefined
      const label=p?p.done+' / '+p.goal+'問':'記録なし'
      return <div key={date} aria-label={dateLabel(date)+'　'+label+(p?.achieved?'達成':'')}
        className={'daily-date'+(i===6?' today':'')+(p?.achieved?' complete':'')}>
        <span>{i===6?'今日':dayDate(date).getDate()+'日'}</span>
        <b>{p?.achieved?<Check size={17} strokeWidth={3}/>:p?p.done+'/'+p.goal:'—'}</b>
      </div>
    })}</div>
  </section>
}
