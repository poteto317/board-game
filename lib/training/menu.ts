import type {Action,Kind} from '../game.ts'
import type {Question} from '../drill/questions.ts'
import type {Group,Row,study} from './study.ts'
import type {MatchCount} from './reviewIndex.ts'
import {evidence,recentChange} from './trends.ts'
import type {Topic} from './topics.ts'
import {basics} from './basics.ts'
import {credit,dayNumber,visibleSlots,type Day,type Journal,type Slot} from './daily.ts'

type Comparison=ReturnType<typeof recentChange>
type Signal={boost:number;change?:string}
export type Task={
  id:string;topic:Topic;personal:boolean;label:string;reason:string
  question:()=>Question
}
type Candidate=Task&{score:number;position:()=>string}
type Book=ReturnType<typeof study>
type Past={age:number;slot:Slot}

function signal(group:Group,matches:MatchCount[]):Signal{
  const data=evidence(matches,group.rows,group.topic)
  const minor=!group.blunders
  const scores:[Comparison,string][]=[
    [recentChange(data.games,'games',minor),minor?'疑問手率':'悪手率'],
    [recentChange(data.practice,'practice'),'自力正解率']
  ]
  let boost=0,change:string|undefined
  // A drop in performance outweighs a gain in the other metric. Keep
  // reviews available even when performance in actual games is improving.
  let worst=Infinity
  for(const [trend,title] of scores){
    if(!trend||!trend.change)continue
    const strength=Math.min(1,trend.size/3)
    const weight=(6+Math.min(12,Math.abs(trend.change)/2))*strength
    boost+=trend.change<0?weight:-weight*.65
    if(trend.change<worst){
      worst=trend.change
      change=title+'が'+trend.then+'%から'+trend.now+'%に'+(worst<0?'悪化':'改善')
    }
  }
  return {boost,change}
}

function code(a:Action){
  const from=a.drop??a.from
  return from===undefined?a.to:a.promotion?[from,a.to,a.promotion]:[from,a.to]
}
// Identical lines can occur in several games, especially in the opening.
// Filter repeated positions before falling back to a different exercise.
function position(q:Question){
  const line=q.record!.line!
  const start=line.start?JSON.stringify(line.start):q.record!.size??9
  return start+'|'+JSON.stringify(line.steps.slice(0,q.item.index-1).map(code))
}
function pastAnswers(journal:Journal,date:string){
  const past=new Map<string,Past>()
  for(const day of journal.days){
    if(day.date>=date)continue
    const age=dayNumber(date)-dayNumber(day.date)
    for(const slot of visibleSlots(day)){
      if(slot.first&&(!past.has(slot.id)||past.get(slot.id)!.age>age))past.set(slot.id,{age,slot})
    }
  }
  return past
}
function nextReview(past?:Past){
  if(!past)return 0
  if(!past.slot.solved)return 22
  if(credit(past.slot)!=='solo')return 12
  return Math.min(0,(past.age-4)*10)
}
function personal(row:Row,g:Group,trend:Signal,past?:Past):Candidate{
  const {q,stage,track}=row
  const repeat=stage==='review'
  const label=repeat?'もう一度':stage==='known'?'定着チェック':trend.boost<0?'改善を確認':'重点練習'
  const recent=track?.last
  const why=repeat?(recent==='hint'?'前回はヒントで正解':recent==='reveal'?'前回は解答を確認':
    track?.fixed?'前回は解き直して正解':'前回の要復習'):
    stage==='known'?'前に解けた問題をおさらい':g.games>1?g.games+'局で見直しが必要':
    '自分の'+q.item.ply+'手目の'+(q.item.grade==='blunder'?'悪手':'疑問手')
  const score=(repeat?105:stage==='new'?80:11)+Math.min(18,g.weight/3)+
    row.weight+trend.boost+nextReview(past)
  return {id:q.key!,topic:g.topic,personal:true,label,reason:trend.change??why,score,
    position:()=>position(q),question:()=>q}
}

function candidates(kind:Kind,date:string,journal:Journal,book:Book,matches:MatchCount[]){
  const history=pastAnswers(journal,date)
  const pool:Candidate[]=[]
  const trends=new Map<Topic,Signal>()
  for(const group of book.groups){
    const trend=signal(group,matches)
    if(group.active.length)trends.set(group.topic,trend)
    for(const row of group.rows)pool.push(personal(row,group,trend,history.get(row.q.key!)))
  }
  const bank=basics(kind)
  const offset=(dayNumber(date)*4)%bank.length
  for(const [index,b] of bank.entries()){
    const past=history.get(b.id)
    const trend=trends.get(b.topic)
    const review=past&&credit(past.slot)!=='solo'
    const rotation=((index-offset+bank.length)%bank.length)/bank.length
    pool.push({id:b.id,topic:b.topic,personal:false,question:b.question,
      label:review?'基礎の復習':'基礎問題',
      reason:review?'前回つまずいた形に再挑戦':trend?'苦手なテーマを別の形で練習':b.focus,
      score:(trend?9+trend.boost*.5:0)+nextReview(past)-rotation,
      position:()=>'9|'+JSON.stringify(b.moves.slice(0,-1))})
  }
  return pool
}

// The dated slots are identifiers only. Never persist a board or an
// answer. Reconnect each slot to the currently authorized seat and game.
export function makeMenu(kind:Kind,date:string,journal:Journal,book:Book,matches:MatchCount[]){
  const saved=journal.days.find(d=>d.date===date)
  const pool=candidates(kind,date,journal,book,matches)
  const lookup=new Map(pool.map(c=>[c.id,c]))
  const source=matches.length+'-'+(matches[0]?.id??'')+'-'+book.total
  const slots:Slot[]=[],tasks:Task[]=[]
  const positions=new Set<string>()
  const frequency=new Map<Topic,number>()
  function take(c:Candidate,slot:Slot){
    const id=c.position()
    if(positions.has(id))return false
    positions.add(id)
    frequency.set(c.topic,(frequency.get(c.topic)??0)+1)
    slots.push(slot)
    tasks.push(c)
    return true
  }
  // Keep the order after a reload. If new records arrive, refresh only
  // untouched slots. A changed shared seat cannot retain another player's tasks.
  const resume=saved?.source===source&&saved.slots.every(s=>lookup.has(s.id))
  for(const slot of saved?.slots??[]){
    const entry=lookup.get(slot.id)
    if(entry&&(slot.first||resume)){
      take(entry,slot)
      lookup.delete(slot.id)
    }
  }
  // Only the best remaining candidate in each theme can win the next slot.
  // Long histories can contain many copies of the same opening sequence.
  const queues=new Map<Topic,Candidate[]>()
  if(slots.length<5)for(const candidate of lookup.values()){
    const queue=queues.get(candidate.topic)??[]
    queue.push(candidate)
    queues.set(candidate.topic,queue)
  }
  for(const queue of queues.values())queue.reverse().sort((a,b)=>a.score-b.score)
  while(slots.length<5){
    let best:Candidate[]|undefined
    let top=-Infinity
    for(const [topic,queue] of queues){
      if(!queue.length)continue
      const score=queue[queue.length-1].score-(frequency.get(topic)??0)*12
      if(score>top){best=queue;top=score}
    }
    if(!best)break
    const candidate=best.pop()!
    take(candidate,{id:candidate.id})
  }
  const day:Day={date,goal:saved?.goal??journal.goal,source,slots}
  return {day,tasks}
}
