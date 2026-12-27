import {answer,dayKey,dayNumber,keepDay,type Day,type Goal} from '../training/daily.ts'
import type {Attempt} from '../training/track.ts'
import {assess,discardPlan,type Candidate} from './advice.ts'
import type {Log} from './match.ts'
import {deal,firstStart,type Seat} from './model.ts'
import {advance} from './record.ts'
import {type Tile,tiles,kinds} from './tiles.ts'
import {view,type View} from './view.ts'

export const topicNames={speed:'手を進める',width:'受け入れを広げる',guard:'リーチへの守り'}
export type Topic=keyof typeof topicNames
export const topics=Object.keys(topicNames) as Topic[]
export type Problem={
  id:string;topic:Topic;position:View;index:number;played?:Tile;best:Candidate;answers:Tile[];actual?:Candidate
}
export type Review={at:number;total:number;problems:Problem[]}
export type Study={goal:Goal;days:Day[];attempts:{id:string;topic:Topic;at:number;outcome:Attempt;fixed?:true}[]}
export const emptyStudy=():Study=>({goal:3,days:[],attempts:[]})
export const grade=(problem:Problem,tile:Tile)=>problem.answers.includes(tile)

function question(position:View,id:string,index:number,played?:Tile,topic?:Topic):Problem|undefined{
  const rows=assess(position)
  if(rows.length<2||position.options.some(o=>o.type==='tsumo'))return
  const {best,defend}=discardPlan(rows)
  const actual=rows.find(c=>c.option.tile===played)
  if(!topic&&actual){
    if(defend){
      if(!actual.safe)topic='guard'
    }else if(actual.distance>best.distance)topic='speed'
    else if(actual.distance===best.distance&&actual.count+4<=best.count&&actual.count<=best.count*.75)topic='width'
  }
  if(!topic)return
  const answers=rows.filter(c=>topic==='guard'?c.safe:c.distance===best.distance&&c.count===best.count)
    .map(c=>c.option.tile!)
  return {id,position,index,played,topic,best,actual,answers}
}

// Judge only choices that the player really made with the information they
// had at that moment. Future draws and the contents of other hands are absent.
export function scan(log:Log,seat:Seat,source='game',at=0,anchor=0):Review{
  const problems:Problem[]=[]
  let r=deal(log.start),total=0
  for(const [i,event] of log.steps.entries()){
    if(i>=anchor&&Number(event[0])===seat&&/^(discard|riichi):/.test(event.slice(1))){
      const v=view(r,seat)
      const legal=new Set(v.options.filter(o=>o.type==='discard').map(o=>o.tile))
      if(legal.size>1&&!v.options.some(o=>o.type==='tsumo')){
        total++
        const p=question(v,source+'-'+seat+'-'+i,i,event.split(':')[1].slice(0,2))
        if(p)problems.push(p)
      }
    }
    r=advance(r,event)
  }
  return {at,total,problems}
}
export const analyze=(log:Log,seat:Seat)=>scan(log,seat).problems

export function sampleProblems():Problem[]{
  const examples:[Topic,string,Tile,Tile?][]=[
    ['speed','m12345p45677s789','z6'],
    ['guard','m147p147s147z1234','z7','p4'],
    ['width','m12367p34577s123','m9'],
    ['speed','m123789p456s234z1','z2'],
    ['guard','m258p147s158z1356','s4','s1'],
    ['width','m345p23468s34599','p5'],
    ['speed','m234p456s456789z6','z7'],
    ['guard','m147p258s147z2356','z7','m7']
  ]
  return examples.map(([topic,text,draw,safe],i)=>{
    // Construct just a teaching position. No private hand or wall accompanies it.
    const r=deal(firstStart(kinds.flatMap(t=>[t,t,t,t])))
    r.hands[0].tiles=tiles(text)
    r.hands[0].draw=draw
    r.hands[0].river=[{tile:'z3'}]
    r.wall[130]='z2'
    if(safe){
      r.hands[1].riichi=1
      r.hands[1].river=[{tile:safe,riichi:true}]
    }
    const problem=question(view(r,0),'example-'+i,0,undefined,topic)
    if(!problem)throw new Error('例題の手牌を確認してください')
    return problem
  })
}

export function report(reviews:Review[],data:Study,filter?:Topic){
  const days=new Map<string,{date:string;total:number;bad:number;attempts:number;correct:number}>()
  const day=(at:number)=>{
    const date=dayKey(new Date(at))
    const row=days.get(date)??{date,total:0,bad:0,attempts:0,correct:0}
    days.set(date,row)
    return row
  }
  let total=0,bad=0,attempts=0,correct=0
  for(const r of reviews){
    const count=r.problems.filter(p=>!filter||filter===p.topic).length
    const row=day(r.at)
    row.total+=r.total;row.bad+=count
    total+=r.total;bad+=count
  }
  for(const a of data.attempts){
    if(filter&&a.topic!==filter)continue
    const row=day(a.at)
    row.attempts++;attempts++
    if(a.outcome==='solo'){row.correct++;correct++}
  }
  const trends=Array.from(days.values()).sort((a,b)=>a.date.localeCompare(b.date))
    .map(d=>({...d,accuracy:d.attempts?d.correct/d.attempts:null,rate:d.total?d.bad/d.total:null}))
  return {total,bad,attempts,correct,trends}
}

export function focus(reviews:Review[],data:Study){
  return topics.map(topic=>{
    const stats=report(reviews,data,topic)
    const recent=data.attempts.filter(a=>a.topic===topic).slice(-8)
    const weakness=recent.reduce((n,a)=>n+(a.outcome==='solo'?-1:a.fixed?0.5:2),0)
    const priority=stats.bad/Math.max(1,stats.total)*10+weakness
    return {topic,...stats,priority}
  }).sort((a,b)=>b.priority-a.priority)
}
export function practiceOrder(data:Study,items:Problem[],date:string){
  const last=new Map(data.attempts.map(a=>[a.id,a]))
  const rank=focus([{total:items.length,problems:items.filter(p=>p.played),at:0}],data)
  const weight=(p:Problem)=>{
    const a=last.get(p.id)
    const topic=rank.find(d=>d.topic===p.topic)!
    return (a?a.outcome==='solo'?-60:a.fixed?16:40:10)+(p.played?20:0)+topic.priority
  }
  const offset=dayNumber(date)%Math.max(items.length,1)
  return [...items.slice(offset),...items.slice(0,offset)].sort((a,b)=>weight(b)-weight(a))
}

export function planDay(data:Study,items:Problem[],date=dayKey(),goal:Goal=data.goal):Day{
  const old=data.days.find(day=>day.date===date)
  const all=new Map(items.map(p=>[p.id,p]))
  const slots=(old?.slots??[]).filter(s=>s.solved||all.has(s.id))
  for(const p of practiceOrder(data,items,date)){
    if(slots.length>=5)break
    if(!slots.some(s=>s.id===p.id))slots.push({id:p.id})
  }
  return {date,goal,slots,source:'mahjong'}
}

export function practiceResult(data:Study,p:Problem,outcome:Attempt,at:number,day?:Day,retry=false):Study{
  const attempts=data.attempts.slice()
  if(retry){
    const i=attempts.map(a=>a.id).lastIndexOf(p.id)
    if(i>=0&&(outcome==='solo'||outcome==='hint'))attempts[i]={...attempts[i],fixed:true}
  }else attempts.push({id:p.id,topic:p.topic,at,outcome})
  const journal=day?keepDay(data,answer(day,p.id,outcome)):data
  return {goal:journal.goal,days:journal.days,attempts:attempts.slice(-1000)}
}

// A tab can keep practicing while storage is full. Another tab may have
// saved new answers in the meantime. A retry fixes the original attempt.
export function mergeStudy(preferred:Study,other:Study):Study{
  const rows=new Map<string,Study['attempts'][number]>()
  for(const a of [...preferred.attempts,...other.attempts]){
    const key=a.id+'-'+a.at+'-'+a.outcome
    if(!rows.has(key)||a.fixed)rows.set(key,a)
  }
  const attempts=Array.from(rows.values()).sort((a,b)=>a.at-b.at).slice(-1000)
  const days=new Map(preferred.days.map(day=>[day.date,day]))
  for(const day of other.days){
    const prior=days.get(day.date)
    if(!prior){days.set(day.date,day);continue}
    const byId=new Map(prior.slots.map(s=>[s.id,s]))
    for(const slot of day.slots){
      const s=byId.get(slot.id)
      if(!s?.first){byId.set(slot.id,slot);continue}
      if(!slot.first)continue
      const first=s.first===slot.first?s.first:attempts.find(a=>
        a.id===slot.id&&dayKey(new Date(a.at))===day.date&&(a.outcome===s.first||a.outcome===slot.first)
      )?.outcome??s.first
      byId.set(slot.id,{id:slot.id,first,...(s.solved||slot.solved?{solved:true}:{})})
    }
    const slots=Array.from(byId.values())
    if(slots.length>5)slots.sort((a,b)=>Number(!!b.solved)-Number(!!a.solved)||Number(!!b.first)-Number(!!a.first))
    days.set(day.date,{...prior,slots:slots.slice(0,5)})
  }
  return {goal:preferred.goal,attempts,days:Array.from(days.values()).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,28)}
}
