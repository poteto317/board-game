import type {Level} from '../cpu/level.ts'
import {newResultId} from '../results.ts'
import {actors,choices,type Option} from './actions.ts'
import {decide,matchesDecision,type Method} from './cpu.ts'
import {explain} from './explain.ts'
import {newMatch,nextRound,step,type Log,type Match} from './match.ts'
import type {Format,Round,Seat} from './model.ts'
import {readAll,replay,replayMatch} from './record.ts'
import {InvalidMahjong} from './round.ts'
import {validPacked} from './validation.ts'
import {view} from './view.ts'

export type LocalMode='cpu'|'shared'|'coach'|'practice'
export type Settings={mode:LocalMode;seat:Seat;people:number;level:Level}
export type Frame={seat:Seat;key:string;method?:Method}
export type Session=Settings&{
  match:Match;id:string;updated:number;anchor:number;frames:Frame[]
}
export type Packed=Omit<Session,'match'>&{v:1;format:Format;logs:Log[]}
export type MahjongRecord=Omit<Packed,'updated'|'frames'|'mode'>&{
  at:number;mode:LocalMode|'online';points:number[];quit?:Seat
}

export function begin(settings:Settings,match=newMatch('single')):Session{
  return {...settings,id:newResultId(),updated:Date.now(),match,frames:[],anchor:match.log.steps.length}
}
export function isHuman(s:Settings,seat?:Seat){
  return seat!==undefined&&(s.mode==='shared'?seat<s.people:seat===s.seat)
}
export function actor(s:Session):Seat|undefined{
  const active=actors(s.match.round)
  return active.find(who=>!isHuman(s,who))??active[0]
}

// A discard that started a response window remains visible until arbitration.
// If the final respondent passed, the winner or caller can be an earlier seat.
function publicFrames(s:Settings,prior:Round,r:Round,act:Frame):Frame[]{
  const {seat,key}=act
  if(s.mode!=='coach'||key==='resign')return []
  if(!prior.pending)return [act]
  const frames:Frame[]=seat===s.seat&&key==='pass'?[act]:[]
  const last=r.last
  if(!r.pending&&last&&['chi','pon','kan','ron'].includes(last.type)){
    const original=prior.pending.answers[last.seat]??key
    frames.push(last.seat===seat?act:{seat:last.seat,key:original,
      method:last.seat===s.seat?undefined:last.type==='ron'?'win':'meld'})
  }
  return frames
}
export function move(s:Session,seat:Seat,key:string,method?:Method):Session{
  if(s.frames.length&&key!=='resign')throw new InvalidMahjong()
  const match=step(s.match,seat,key)
  const frames=publicFrames(s,s.match.round,match.round,{seat,key,method})
  return {...s,match,frames,updated:Date.now()}
}
export function cpuStep(s:Session){
  const seat=actor(s)
  if(seat===undefined||isHuman(s,seat)||s.frames.length)return s
  const d=decide(view(s.match.round,seat),s.level)
  return move(s,seat,d.option.key,d.method)
}
export function skipFrame(s:Session){
  return {...s,frames:s.frames.slice(1),updated:Date.now()}
}
export function frameViews(s:Session){
  const f=s.frames[0]
  if(!f)return null
  const m=s.match
  const prior=replay(m.log,m.log.steps.length-1)
  const before=view(prior,s.seat),after=view(m.round,s.seat)
  let option:Option|undefined=choices(prior,f.seat).find(o=>o.key===f.key)
  if(!option&&prior.pending?.answers[f.seat]===f.key&&m.round.last?.seat===f.seat){
    const {type,tile,meld}=m.round.last
    if(type==='chi'||type==='pon'||type==='kan'||type==='ron')option={type,tile,meld,key:f.key}
  }
  if(!option)throw new InvalidMahjong()
  return {before,after,explanation:explain(before,after,f.seat,{option,method:f.method})}
}
export function continueSession(s:Session):Session{
  return {...s,match:nextRound(s.match),updated:Date.now(),anchor:0,frames:[]}
}

export function undoIndex(s:Session){
  if(s.mode==='shared'||s.match.round.result)return -1
  const {steps}=s.match.log
  for(let i=steps.length-1;i>=s.anchor;i--)if(steps[i][0]===String(s.seat))return i
  return -1
}
export function undo(s:Session):Session{
  const index=undoIndex(s)
  if(index<0)return s
  const log={...s.match.log,steps:s.match.log.steps.slice(0,index)}
  const round=replay(log,index)
  return {...s,updated:Date.now(),match:{...s.match,log,round},frames:[]}
}

export function pack(s:Session):Packed{
  const {match,...fields}=s
  return {...fields,v:1,format:match.format,logs:[...match.past,match.log]}
}
// A saved explanation is an unconsumed suffix of the last public action.
function validateFrames(s:Session){
  const {log,round}=s.match
  const event=log.steps.at(-1)
  if(!event)throw new InvalidMahjong()
  const seat=Number(event[0]) as Seat,key=event.slice(1)
  const prior=replay(log,log.steps.length-1)
  const direct=s.frames.find(f=>f.seat===seat&&f.key===key)
  const method=isHuman(s,seat)?undefined:direct?.method
  if(direct&&!isHuman(s,seat)&&!matchesDecision(view(prior,seat),s.level,key,method))throw new InvalidMahjong()
  const expected=publicFrames(s,prior,round,{seat,key,method}).slice(-s.frames.length)
  if(expected.length!==s.frames.length||expected.some((f,i)=>{
    const saved=s.frames[i]
    return f.seat!==saved.seat||f.key!==saved.key||f.method!==saved.method
  }))throw new InvalidMahjong()
}
export function restore(d:Packed):Session{
  if(!validPacked(d))throw new InvalidMahjong()
  const {v,format,logs,...fields}=d
  const match=readAll(replayMatch(format,logs,fields.mode==='practice'))
  if(v!==1||match.round.result?.quit!==undefined||match.done&&!fields.frames.length)throw new InvalidMahjong()
  const s={...fields,match}
  if(s.frames.length)validateFrames(s)
  return s
}
export function finish(s:Session,at=s.updated):MahjongRecord{
  if(!s.match.done)throw new InvalidMahjong()
  const {mode,level,seat,id,people,anchor,match}=s
  return {v:1,mode,seat,people,id,at,level,anchor,format:match.format,
    points:match.round.points,quit:match.round.result?.quit,logs:[...match.past,match.log]}
}
