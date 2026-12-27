import {levels} from '../cpu/level.ts'
import type {Entry} from '../player/identity.ts'
import {goals,dayDate,dayKey} from '../training/daily.ts'
import {validProgress} from '../tutorial/progress.ts'
import {methods} from './cpu.ts'
import type {Log} from './match.ts'
import {readAll,replayMatch} from './record.ts'
import {formats,seats} from './model.ts'
import type {MahjongRecord,Packed} from './session.ts'
import {topics,type Study} from './study.ts'
import {validWall} from './tiles.ts'

export const prefix='banbiyori-mj-v1-'
export const storageKey=(suffix:string)=>prefix+suffix
export const modes=['cpu','coach','practice','shared'] as const
const id=/^[a-f0-9]{32}$/
const question=/^(?:example-\d{1,3}|[0-9a-f]{32}-\d{1,2}-[0-3]-\d{1,3})$/
const action=/^(?:resign|ron|tsumo|pass|abort|(?:riichi|discard):(?:[mps]\d|z[1-7])_?|(?:chi|pon|kan|ankan|kakan):[mpsz][0-9+=-]{3,5})$/
const integer=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const time=(n:number)=>integer(n,8640000000000000)
const score=(points:number[],sticks=0)=>Array.isArray(points)&&points.length===4&&
  points.every(n=>Number.isSafeInteger(n)&&n%100===0&&Math.abs(n)<1000000)&&points.reduce((a,b)=>a+b)+sticks*1000===100000

function validLog(log:Log){
  const a=log?.start
  return !!a&&validWall(a.wall)&&seats.includes(a.dealer)&&integer(a.number,7)&&a.dealer===a.number%4&&
    integer(a.honba,32)&&integer(a.sticks,100)&&score(a.points,a.sticks)&&
    (log.award===undefined||seats.includes(log.award))&&
    Array.isArray(log.steps)&&log.steps.length<=400&&log.steps.every(k=>typeof k==='string'&&k.length<=18&&/^[0-3]/.test(k)&&action.test(k.slice(1)))
}
function validCommon(s:Packed|MahjongRecord){
  return !!s&&s.v===1&&typeof s.id==='string'&&id.test(s.id)&&seats.includes(s.seat)&&
    Object.prototype.hasOwnProperty.call(formats,s.format)&&levels.includes(s.level)&&
    integer(s.people,4)&&(s.mode==='shared'||s.mode==='online'?s.people>=2&&s.seat<s.people:s.people===1)&&
    Array.isArray(s.logs)&&s.logs.length>0&&s.logs.length<=(s.format==='single'?1:32)&&s.logs.every(validLog)&&
    integer(s.anchor,s.mode==='practice'?s.logs[0].steps.length:0)
}
export function validPacked(value:unknown):value is Packed{
  const s=value as Packed
  return validCommon(s)&&modes.includes(s.mode)&&time(s.updated)&&
    Array.isArray(s.frames)&&s.frames.length<=(s.mode==='coach'?2:0)&&s.frames.every(f=>
      !!f&&seats.includes(f.seat)&&typeof f.key==='string'&&action.test(f.key)&&
      (f.method===undefined||methods.includes(f.method)))
}
export function validMahjongRecord(value:unknown):value is MahjongRecord{
  return readAll(checkRecord(value))
}
export function* checkRecord(value:unknown):Generator<void,boolean>{
  const r=value as MahjongRecord
  if(!validCommon(r)||r.mode!=='online'&&!modes.includes(r.mode)||!time(r.at)||!score(r.points)||
    r.quit!==undefined&&!seats.includes(r.quit))return false
  try{
    const m=yield* replayMatch(r.format,r.logs,r.mode==='practice')
    return m.done&&m.round.result?.quit===r.quit&&m.round.points.every((p,i)=>p===r.points[i])
  }catch{return false}
}
const outcomes=['miss','reveal','hint','solo']
function validAnswer(a:Study['attempts'][number]){
  return !!a&&typeof a.id==='string'&&question.test(a.id)&&topics.includes(a.topic)&&time(a.at)&&
    outcomes.includes(a.outcome)&&(a.fixed===true||a.fixed===undefined)
}
function validDay(day:Study['days'][number]){
  return !!day&&typeof day.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(day.date)&&dayKey(dayDate(day.date))===day.date&&
    goals.includes(day.goal)&&day.source==='mahjong'&&Array.isArray(day.slots)&&day.slots.length<=5&&
    day.slots.every(s=>!!s&&typeof s.id==='string'&&question.test(s.id)&&(s.first===undefined||outcomes.includes(s.first))&&
      (s.solved===undefined||s.solved===true))&&new Set(day.slots.map(s=>s.id)).size===day.slots.length
}
export function validStudy(value:unknown):value is Study{
  const d=value as Study
  return !!d&&goals.includes(d.goal)&&Array.isArray(d.attempts)&&d.attempts.length<=1000&&d.attempts.every(validAnswer)&&
    Array.isArray(d.days)&&d.days.length<=28&&d.days.every(validDay)
}

// Salvage independent rows only on read. Account updates and new saves
// must still pass the complete validation above.
export function recoverStudy(value:unknown):Study{
  const d=value as Study
  return {
    goal:goals.includes(d?.goal)?d.goal:3,
    attempts:Array.isArray(d?.attempts)?d.attempts.filter(validAnswer).slice(-1000):[],
    days:Array.isArray(d?.days)?d.days.filter(validDay).slice(0,28):[]
  }
}

export function mahjongEntry({key,value,revision}:Entry){
  const suffix=key.slice(prefix.length)
  const saved=modes.some(m=>m===suffix)
  if(value===null)return saved
  if(typeof value!=='string'||value.length>262144)return false
  try{
    const data:unknown=JSON.parse(value)
    if(saved)return validPacked(data)&&data.mode===suffix
    if(suffix==='study')return validStudy(data)
    if(suffix==='lessons')return validProgress(data)
    if(/^seat-[a-f0-9]{32}$/.test(suffix))return typeof data==='number'&&integer(data,3)
    return revision===0&&validMahjongRecord(data)&&suffix==='result-'+data.id
  }catch{return false}
}
