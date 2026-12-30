import {levels,type Level} from '../cpu/level.ts'
import type {Finish,Summary} from '../results.ts'
import type {Entry} from '../player/identity.ts'
import {placeOf,scoreOf,type Match} from './game.ts'

export type UnoResult=Finish&{
  mode:'cpu'|'online'
  count:2|3|4
  level:Level
  place:number|null
  score:number
  result:'win'|'loss'|'draw'
  quit:boolean
}
export const unoPrefix='banbiyori-uno-v1-'
const keys=new Set(['id','at','mode','count','level','place','score','result','quit'])

export function isUnoResult(value:unknown):value is UnoResult{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const list=Object.keys(value)
  if(list.length!==9||!list.every(k=>keys.has(k)))return false
  const r=value as UnoResult
  if(typeof r.id!=='string'||!/^[0-9a-f]{32}$/.test(r.id)||!Number.isSafeInteger(r.at)||r.at<=0||r.at>8640000000000000)return false
  if(r.mode!=='cpu'&&r.mode!=='online')return false
  if(r.count!==2&&r.count!==3&&r.count!==4)return false
  if(!levels.includes(r.level))return false
  if(!Number.isSafeInteger(r.score)||r.score<0||r.score>4000)return false
  if(typeof r.quit!=='boolean')return false
  if(r.quit){
    return r.mode==='online'&&r.place===null&&r.result==='loss'&&r.score===0
  }
  if(r.result==='win')return r.place===1
  if(r.result==='draw')return r.place===1&&r.score===0
  if(r.result==='loss')return Number.isInteger(r.place)&&(r.place as number)>=2&&(r.place as number)<=r.count&&r.score===0
  return false
}

export function parseUno(raw:unknown){
  if(typeof raw!=='string'||!raw||raw.length>512)return
  try{
    const row:unknown=JSON.parse(raw)
    if(isUnoResult(row))return row
  }catch{}
}

export function validUnoEntry(e:Entry){
  const row=e.revision===0&&parseUno(e.value)
  return !!row&&e.key===unoPrefix+row.id
}

export function resultFor(
  m:Match,seat:number,mode:'cpu'|'online',level:Level,finish:Finish,quit=m.resigned.includes(seat)
):UnoResult{
  const count=m.count as 2|3|4
  if(quit){
    return {id:finish.id,at:finish.at,mode:'online',count,level,place:null,score:0,result:'loss',quit:true}
  }
  const place=placeOf(m,seat)
  const score=scoreOf(m,seat)
  const result:UnoResult['result']=m.draw&&place===1?'draw':m.winner===seat?'win':'loss'
  return {id:finish.id,at:finish.at,mode,count,level,place,score,result,quit:false}
}

export function unoSummary(rows:UnoResult[],level?:Level):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length
  const wins=matches.filter(r=>r.result==='win').length
  const losses=matches.filter(r=>r.result==='loss').length
  return {played,wins,losses,draws:played-wins-losses,rate:wins+losses?wins/(wins+losses):null}
}
