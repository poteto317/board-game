import {deal,firstStart,type Format,type Round,type Seat} from './model.ts'
import {awardSticks,finishRound,newMatch,nextRound,type Match,type Log} from './match.ts'
import {apply,InvalidMahjong} from './round.ts'

export function advance(r:Round,event:string){
  if(!/^[0-3]/.test(event))throw new InvalidMahjong()
  return apply(r,Number(event[0]) as Seat,event.slice(1))
}

export function replay(log:Log,index:number):Round{
  if(!Number.isInteger(index)||index<0||index>log.steps.length)throw new InvalidMahjong()
  let r=deal(log.start)
  for(let i=0;i<index;i++)r=advance(r,log.steps[i])
  if(index===log.steps.length&&r.result&&log.award!==undefined)return awardSticks(r,log.award)
  return r
}

// Rebuild each settlement from legal actions, then derive the next opening
// scores and dealer. Only a practice game may start in a later round.
export function* replayMatch(format:Format,logs:Log[],practice:boolean):Generator<void,Match>{
  if(!logs.length||practice&&format!=='single')throw new InvalidMahjong()
  const first=logs[0].start
  let match=newMatch(format,practice?first:firstStart(first.wall))
  for(const [i,log] of logs.entries()){
    if(i)match=nextRound(match,log.start.wall)
    const a=match.log.start,b=log.start
    if(a.number!==b.number||a.dealer!==b.dealer||a.honba!==b.honba||a.sticks!==b.sticks||
      a.points.some((p,j)=>p!==b.points[j]))throw new InvalidMahjong()
    let round=match.round
    for(const [index,event] of log.steps.entries()){
      round=advance(round,event)
      if(index%16===15)yield
    }
    match={...match,log:{start:b,steps:log.steps},round}
    if(round.result)match=finishRound(match)
    if(match.log.award!==log.award)throw new InvalidMahjong()
  }
  return match
}

// Single-game restore and server validation need the result immediately.
export function readAll<T>(job:Generator<void,T>){
  let step=job.next()
  while(!step.done)step=job.next()
  return step.value
}

export function branch(log:Log,index:number):Match{
  const round=replay(log,index)
  if(round.result)throw new InvalidMahjong()
  return {format:'single',log:{start:log.start,steps:log.steps.slice(0,index)},round,done:false,past:[]}
}
