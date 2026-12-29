import {levels,type Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {Entry} from '../player/identity.ts'
import type {HockeySnapshot} from './room.ts'
import type {Finish,Summary,Mode} from '../results.ts'
import {winning} from './match.ts'

export type HockeyResult=Finish&{level:Level|'online';blue:number;red:number}
export const hockeyPrefix='banbiyori-hockey-v1-'

function valid(r:HockeyResult){
  return !!r&&typeof r.id==='string'&&/^[a-f0-9]{32}$/.test(r.id)&&
    Number.isSafeInteger(r.at)&&r.at>0&&r.at<=8640000000000000&&(r.level==='online'||levels.includes(r.level))&&
    Number.isInteger(r.blue)&&Number.isInteger(r.red)&&Math.min(r.blue,r.red)>=0&&
    Math.max(r.blue,r.red)===winning&&r.blue!==r.red&&
    Object.keys(r).every(k=>['id','at','level','blue','red'].includes(k))
}

function parse(raw:string|null){
  if(!raw||raw.length>512)return
  try{
    const r:HockeyResult=JSON.parse(raw)
    if(valid(r))return r
  }catch{}
}

export function validHockeyEntry(e:Entry){
  if(e.revision!==0||typeof e.value!=='string')return false
  const r=parse(e.value)
  return !!r&&e.key===hockeyPrefix+r.id
}
export function saveHockey(r:HockeyResult){
  const book=activeBook()
  if(!book||!valid(r))return false
  const key=hockeyPrefix+r.id,raw=JSON.stringify(r)
  if(book.hasConflict(key))return false
  const existing=book.read(key)
  return existing===null?book.write(key,raw):existing===raw
}

export function onlineHockeyResult(s:HockeySnapshot):HockeyResult|undefined{
  const {finished,seat,game,rink:{score}}=s
  if(!finished||game.outcome?.winner==null||score[game.outcome.winner]!==winning)return
  return {...finished,level:'online',blue:score[seat],red:score[1-seat]}
}

export function readHockey(mode?:Mode):HockeyResult[]{
  const book=activeBook()
  if(!book)return []
  const rows=new Map<string,HockeyResult>()
  for(const raw of book.values(hockeyPrefix)){
    const r=parse(raw)
    if(r&&(!mode||mode===(r.level==='online'?'online':'cpu'))&&book.read(hockeyPrefix+r.id)===raw)rows.set(r.id,r)
  }
  return [...rows.values()].sort((a,b)=>b.at-a.at)
}

export function hockeySummary(rows:HockeyResult[],level?:Level):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.blue===winning).length
  return {played,wins,losses:played-wins,draws:0,rate:played?wins/played:null}
}
