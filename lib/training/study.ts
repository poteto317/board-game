import type {Question} from '../drill/questions.ts'
import type {Track} from './track.ts'
import {topicInfo,type Topic} from './topics.ts'

type Evidence={mark?:'solved'|'review';track?:Track}
export type Stage='new'|'review'|'known'
export type Row=Evidence&{q:Question;stage:Stage;weight:number}
function totals(rows:Row[]){
  const c={tries:0,solo:0,hint:0,miss:0,reveal:0,repaired:0,legacyReview:0,legacySolved:0,unaided:0}
  for(const r of rows){
    if(r.track){
      const {solo,hint,miss,reveal,repaired,last}=r.track
      c.tries+=solo+hint+miss+reveal
      c.solo+=solo;c.hint+=hint;c.miss+=miss;c.reveal+=reveal;c.repaired+=repaired
      if(last==='solo')c.unaided++
    }else if(r.mark==='solved')c.legacySolved++
    else if(r.mark==='review')c.legacyReview++
  }
  return c
}
export type Counts=ReturnType<typeof totals>
export const percent=(c:Counts)=>c.tries?Math.round(100*c.solo/c.tries):null

function rowOf(q:Question,evidence:Evidence):Row{
  const {mark,track:t}=evidence
  const stage:Stage=t?(t.last==='solo'?'known':'review'):mark==='review'?'review':mark?'known':'new'
  const severity=q.item.grade==='blunder'?2:0
  // An unresolved first attempt ranks above a new issue. A clean
  // independent solve retires it until another encounter needs help.
  const difficulty=t?Math.min(3,t.miss+t.reveal+t.hint):0
  const weight=stage==='review'?(t?.fixed||t?.last==='hint'?7:10)+difficulty+severity:
    stage==='new'?4+severity:t?Math.max(0,2-t.streak):2
  return {...evidence,q,stage,weight}
}
function compare(a:Row,b:Row){
  return b.weight-a.weight||(a.track?.at??0)-(b.track?.at??0)||
    (b.q.record?.at??0)-(a.q.record?.at??0)||b.q.item.ply-a.q.item.ply
}
function group(topic:Topic,rows:Row[]){
  rows.sort(compare)
  const byGame=new Map<string,number>()
  for(const {q,weight,stage} of rows){
    const id=q.record!.id
    // Within one game, limit the influence of a long sequence of
    // related mistakes. Repetition across games is stronger evidence.
    byGame.set(id,Math.max(byGame.get(id)??0,stage==='known'?0:weight))
  }
  const active=rows.filter(r=>r.stage!=='known')
  const review=active.filter(r=>r.stage==='review')
  const blunders=rows.filter(r=>r.q.item.grade==='blunder').length
  const weight=rows[0].weight*2+[...byGame.values()].reduce((a,b)=>a+b,0)+Math.min(4,active.length)
  const info=topicInfo(rows[0].q.record!.kind,topic)
  return {topic,info,rows,games:byGame.size,blunders,counts:totals(rows),active,review,weight}
}
export type Group=ReturnType<typeof group>

// The caller selects a single game and resolves any shared seats first.
// Keep the original questions so a topic opens only its own positions.
export function study(items:Question[],read:(q:Question)=>Evidence=()=>({})){
  const buckets=new Map<Topic,Row[]>()
  const seen=new Set<string>()
  for(const q of items){
    if(!q.record||!q.key||seen.has(q.key)||q.record.mode!=='shared'&&q.record.side!==q.item.side)continue
    seen.add(q.key)
    const topic=q.item.topic??'other'
    const part=buckets.get(topic)??[]
    part.push(rowOf(q,read(q)))
    buckets.set(topic,part)
  }
  const groups=[...buckets].map(([topic,rows])=>group(topic,rows))
    .sort((a,b)=>b.weight-a.weight||b.review.length-a.review.length||
      b.active.length-a.active.length||b.games-a.games||b.blunders-a.blunders)
  const rows=groups.flatMap(g=>g.rows).sort(compare)
  return {groups,rows,total:rows.length,counts:totals(rows),review:rows.filter(r=>r.stage==='review'),
    active:rows.filter(r=>r.stage!=='known')}
}

export function chooseSet(rows:Row[],limit=rows.length){
  return rows.slice(0,limit).map(row=>row.q)
}

// A short mixed round samples each active theme before repeating one.
// Review positions always precede untried questions.
export function mixedSet(book:ReturnType<typeof study>,limit=5){
  const set:Question[]=[]
  const stages:Stage[]=book.active.length?['review','new']:['known']
  for(const stage of stages){
    const groups=book.groups.map(g=>g.rows.filter(row=>row.stage===stage))
    for(let n=0;set.length<limit&&groups.some(rows=>n<rows.length);n++){
      for(const rows of groups){
        if(rows[n])set.push(rows[n].q)
        if(set.length===limit)break
      }
    }
  }
  return set
}
