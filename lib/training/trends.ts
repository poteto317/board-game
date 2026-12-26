import type {MatchCount} from './reviewIndex.ts'
import type {Row} from './study.ts'
import type {Topic} from './topics.ts'
import {visits} from './track.ts'

type Count={hit:number;extra:number;total:number}
type Sample=Count&{at:number}
export type Metric='games'|'practice'
export type Unit='single'|'five'|'day'|'week'|'month'
export type Point=Count&{first:number;last:number;from:number;to:number;start:number}
export type Scope=Topic|'all'

// A topic limits the numerator only for games. A later game without the
// old error is evidence of progress and must stay in the denominator.
// Practice, on the other hand, only includes attempts on that topic.
export function evidence(matches:MatchCount[],rows:Row[],scope:Scope){
  const byId=new Map<string,Sample>()
  for(const {at,id,turns} of matches)if(turns>0)byId.set(id,{at,total:turns,hit:0,extra:0})
  const practice:Sample[]=[]
  const undated:Count={total:0,hit:0,extra:0}
  for(const {q,track} of rows){
    if(!q.record||scope!=='all'&&scope!==(q.item.topic??'other'))continue
    const game=byId.get(q.record.id)
    if(!game)continue
    if(q.item.grade==='blunder')game.hit++
    if(q.item.grade==='mistake')game.extra++
    if(!track)continue
    undated.total+=track.solo+track.hint+track.miss+track.reveal
    undated.hit+=track.solo
    undated.extra+=track.hint
    for(const [at,outcome] of visits(track)){
      const hit=Number(outcome==='solo'),extra=Number(outcome==='hint')
      undated.total--;undated.hit-=hit;undated.extra-=extra
      practice.push({at,total:1,hit,extra})
    }
  }
  return {games:[...byId.values()],practice,undated}
}

function calendar(at:number,unit:Unit){
  const d=new Date(at)
  d.setHours(0,0,0,0)
  if(unit==='month')d.setDate(1)
  else if(unit==='week')d.setDate(d.getDate()-(d.getDay()+6)%7)
  return d.getTime()
}

// Compare equally sized, disjoint sets even before ten observations
// exist. For an odd count, never give the older set an extra sample.
export function recentChange(samples:Sample[],metric:Metric,include=false){
  const size=Math.min(5,Math.floor(samples.length/2))
  if(!size)return
  const recent=samples.slice().sort((a,b)=>b.at-a.at).slice(0,2*size)
  function combine(part:Sample[]){
    return part.reduce((n,s)=>({total:n.total+s.total,hit:n.hit+s.hit,extra:n.extra+s.extra}),{total:0,hit:0,extra:0})
  }
  const now=combine(recent.slice(0,size)),then=combine(recent.slice(size))
  return {size,now:rate(now,include),then:rate(then,include),change:improvement(now,then,metric,include)!}
}

// Five-at-a-time groups are counted backwards from the newest observation.
// Only the oldest group can be partial. Calendar periods use local time,
// anchored on Monday. No observations in a bucket means no plotted point.
export function series(samples:Sample[],unit:Unit):Point[]{
  const sorted=samples.slice().sort((a,b)=>a.at-b.at)
  const points:Point[]=[]
  for(const [i,s] of sorted.entries()){
    const start=unit==='single'?i:unit==='five'?Math.floor((i-sorted.length)/5):calendar(s.at,unit)
    let p=points[points.length-1]
    if(!p||p.start!==start){
      p={start,from:s.at,to:s.at,first:i+1,last:i+1,hit:0,extra:0,total:0}
      points.push(p)
    }
    p.last=i+1
    p.to=s.at
    p.hit+=s.hit;p.extra+=s.extra;p.total+=s.total
  }
  return points
}

export const hits=(p:Count,include=false)=>p.hit+(include?p.extra:0)
// Sum counts first. A one-move game must not outweigh a long game.
export const rate=(p:Count,include=false)=>Math.round(1000*hits(p,include)/p.total)/10

export function improvement(current:Count,prior:Count|undefined,metric:Metric,include=false){
  if(!prior)return null
  const difference=rate(current,include)-rate(prior,include)
  return Math.round((metric==='games'?-1:1)*difference*10)/10
}
