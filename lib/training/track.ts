// One observation per visit to a question. Showing an answer is distinct
// from a wrong answer and a correction never adds a new observation.
export type Attempt='solo'|'hint'|'miss'|'reveal'
export type Track=Record<Attempt,number>&{
  last:Attempt;at:number;fixed:boolean;repaired:number;streak:number
}
export function startTry(previous:Track|undefined,answer:Attempt,now:number):Track{
  const last=previous??{solo:0,hint:0,miss:0,reveal:0,repaired:0,streak:0,at:0}
  return {...last,last:answer,at:Math.max(last.at+1,now),[answer]:last[answer]+1,
    fixed:false,streak:answer==='solo'?last.streak+1:0}
}
export function repair(t:Track,at:number):Track{
  if(at!==t.at||t.fixed||t.last==='solo'||t.last==='hint')return t
  return {...t,repaired:t.repaired+1,fixed:true}
}
export function parseTrack(raw:string|null):Track|undefined{
  if(!raw)return
  try{
    const t:Track=JSON.parse(raw)
    if(!t||!['solo','hint','miss','reveal'].includes(t.last)||typeof t.fixed!=='boolean')return
    if(![t.solo,t.hint,t.miss,t.reveal,t.repaired,t.streak,t.at].every(n=>Number.isSafeInteger(n)&&n>=0))return
    if(!t.at||t.at>=Number.MAX_SAFE_INTEGER||!t[t.last]||t.streak>t.solo||t.repaired>t.miss+t.reveal||
      (t.streak>0)!==(t.last==='solo')||t.fixed&&(!t.repaired||t.last==='solo'||t.last==='hint'))return
    return t
  }catch{return}
}
