import type {Track} from '../training/track.ts'
import type {Exercise} from './drill.ts'
import type {Variant} from './model.ts'
import {handConflict,practiceEvidence} from './practice.ts'
import type {Finding} from './review.ts'
import {topics,type HandTopics,type Topic} from './topics.ts'

export const rate=(part:number,total:number)=>total?Math.round(100*part/total):null

function tendency({actual,best}:Finding){
  const a=actual.move,b=best.move
  if(a.key==='draw'&&b.key==='draw'){
    if(a.cards.length===b.cards.length)return 'selection'
    return a.cards.length>b.cards.length?'many':'few'
  }
  if(a.key==='fold')return 'fold'
  if(b.key==='fold')return 'stay'
  return a.key==='raise'&&(b.key!=='raise'||a.to>b.to)?'excess':'passive'
}

export type Pattern=ReturnType<typeof tendency>
type Row={item:Exercise;track?:Track;weight:number;missed:number}

function priority(t?:Track){
  if(!t)return 2
  if(t.last==='solo')return 0
  return t.fixed||t.last==='hint'?3:4
}

function order(a:Row,b:Row){
  return b.weight-a.weight||b.missed-a.missed||b.item.finding.gap-a.item.finding.gap||
    b.item.record.at-a.item.record.at||a.item.finding.step-b.item.finding.step
}

function totals(rows:Row[]){
  const sum={tries:0,solo:0,hint:0,miss:0,reveal:0,repaired:0}
  for(const {track:t} of rows){
    if(!t)continue
    sum.solo+=t.solo
    sum.hint+=t.hint
    sum.miss+=t.miss
    sum.reveal+=t.reveal
    sum.repaired+=t.repaired
  }
  sum.tries=sum.solo+sum.hint+sum.miss+sum.reveal
  return sum
}

function bucket(topic:Topic){
  return {topic,decisions:0,mistakes:0,blocked:0,rows:[] as Row[],
    affected:new Set<string>(),patterns:new Map<Pattern,Set<string>>()}
}

function addSpot(group:ReturnType<typeof bucket>,item:Exercise,read:typeof practiceEvidence){
  const id=item.record.id
  group.mistakes++
  group.affected.add(id)
  const pattern=tendency(item.finding)
  const ids=group.patterns.get(pattern)??new Set<string>()
  ids.add(id)
  group.patterns.set(pattern,ids)

  const track=read(item)
  if(track==='blocked'){
    group.blocked++
    return
  }
  const missed=track?track.hint+track.miss+track.reveal:0
  group.rows.push({item,track,missed,weight:priority(track)})
}

function summarize(group:ReturnType<typeof bucket>){
  const {topic,decisions,mistakes,blocked,rows}=group
  const weights=new Map<string,number>()
  const ordered:Exercise[]=[],retry:Exercise[]=[],fresh:Exercise[]=[],mastered:Exercise[]=[]
  for(const {item,weight} of rows.sort(order)){
    const id=item.record.id
    weights.set(id,Math.max(weight,weights.get(id)??0))
    ordered.push(item)
    if(weight>2)retry.push(item)
    else if(weight===2)fresh.push(item)
    else mastered.push(item)
  }
  const score=[...weights.values()].reduce((a,b)=>a+b,0)
  let trend:{kind:Pattern;hands:number}|undefined
  for(const [kind,hands] of group.patterns){
    if(hands.size>(trend?.hands??1))trend={kind,hands:hands.size}
  }
  return {topic,decisions,mistakes,affected:group.affected.size,blocked,trend,priority:score,
    stats:totals(rows),ordered,retry,fresh,mastered}
}

export type FocusGroup=ReturnType<typeof summarize>
function rank(a:FocusGroup,b:FocusGroup){
  return b.priority-a.priority||b.retry.length-a.retry.length||
    b.mistakes/b.decisions-a.mistakes/a.decisions||topics.indexOf(a.topic)-topics.indexOf(b.topic)
}

// Re-read only lightweight practice entries. A result/replay conflict can
// arrive after the asynchronous hand scan has already published a row.
export function focusReport(hands:HandTopics[],variant:Variant,read=practiceEvidence,conflict=handConflict){
  const buckets=new Map(topics.map(k=>[k,bucket(k)]))
  const seen=new Set<string>()
  let conflicts=0
  for(const hand of hands){
    const {record}=hand
    if(record.variant!==variant||seen.has(record.id))continue
    seen.add(record.id)
    if(conflict(record.id)){
      conflicts++
      continue
    }
    for(const group of buckets.values())group.decisions+=hand.counts[group.topic]
    for(const {topic,item} of hand.spots)addSpot(buckets.get(topic)!,item,read)
  }
  const used=[...buckets.values()].filter(g=>g.decisions)
  const groups=used.map(summarize).sort(rank)
  return {groups,hands:seen.size-conflicts,conflicts,
    decisions:used.reduce((n,g)=>n+g.decisions,0),
    mistakes:used.reduce((n,g)=>n+g.mistakes,0),
    blocked:used.reduce((n,g)=>n+g.blocked,0),
    stats:totals(used.flatMap(g=>g.rows)),
    retry:groups.flatMap(g=>g.retry)}
}

export type FocusReport=ReturnType<typeof focusReport>
const limit=5

export function practiceSet(group:FocusGroup){
  const active=group.retry.concat(group.fresh)
  return (active.length?active:group.mastered).slice(0,limit)
}

export function mix({groups}:FocusReport){
  const result:Exercise[]=[]
  const active=groups.some(g=>g.retry.length||g.fresh.length)
  const stages:('retry'|'fresh'|'mastered')[]=active?['retry','fresh']:['mastered']
  for(const stage of stages){
    for(let i=0;groups.some(g=>g[stage][i]);i++){
      for(const group of groups){
        const item=group[stage][i]
        if(item)result.push(item)
        if(result.length===limit)return result
      }
    }
  }
  return result
}
