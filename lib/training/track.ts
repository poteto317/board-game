// One observation per visit to a question. Showing an answer is distinct
// from a wrong answer and a correction never adds a new observation.
export type Attempt='solo'|'hint'|'miss'|'reveal'
export type Visit=[at:number,outcome:Attempt]
export type Track=Record<Attempt,number>&{
  last:Attempt;at:number;fixed:boolean;repaired:number;streak:number
  // Keep earlier visits in the same write as the counters. Version 1.9
  // supplies only the last dated visit. Never assign dates to its totals.
  earlier?:Visit[]
}
export function visits(t:Track):Visit[]{
  return [...(t.earlier??[]),[t.at,t.last]]
}
export function startTry(previous:Track|undefined,answer:Attempt,now:number):Track{
  const last=previous??{solo:0,hint:0,miss:0,reveal:0,repaired:0,streak:0,at:0}
  return {...last,...(previous?{earlier:visits(previous)}:{}),
    last:answer,at:Math.max(last.at+1,now),[answer]:last[answer]+1,
    fixed:false,streak:answer==='solo'?last.streak+1:0}
}
export function repair(t:Track,at:number):Track{
  if(at!==t.at||t.fixed||t.last==='solo'||t.last==='hint')return t
  return {...t,repaired:t.repaired+1,fixed:true}
}
const outcomes=['solo','hint','miss','reveal']
function validEarlier(t:Track){
  if(!Array.isArray(t.earlier))return false
  const counts={solo:0,hint:0,miss:0,reveal:0}
  counts[t.last]++
  let last=0
  for(const visit of t.earlier){
    if(!Array.isArray(visit)||visit.length!==2)return false
    const [at,outcome]=visit
    if(!Number.isSafeInteger(at)||at<=last||at>=t.at||!outcomes.includes(outcome))return false
    if(++counts[outcome]>t[outcome])return false
    last=at
  }
  return true
}
export function parseTrack(raw:string|null):Track|undefined{
  if(!raw)return
  try{
    const t:Track=JSON.parse(raw)
    if(!t||!outcomes.includes(t.last)||typeof t.fixed!=='boolean')return
    if(![t.solo,t.hint,t.miss,t.reveal,t.repaired,t.streak,t.at].every(n=>Number.isSafeInteger(n)&&n>=0))return
    if(!t.at||t.at>8640000000000000||!t[t.last]||t.streak>t.solo||t.repaired>t.miss+t.reveal||
      (t.streak>0)!==(t.last==='solo')||t.fixed&&(!t.repaired||t.last==='solo'||t.last==='hint'))return
    // A damaged optional history must not discard otherwise valid progress.
    if(t.earlier!==undefined&&!validEarlier(t))delete t.earlier
    return t
  }catch{return}
}
