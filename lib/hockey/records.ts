import type {Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {HockeySnapshot} from './room.ts'
import type {Summary,Mode} from '../results.ts'
import {winning} from './match.ts'
import {hockeyPrefix,parse,valid,type HockeyResult} from './result.ts'

export {hockeyPrefix,validHockeyEntry,type HockeyResult} from './result.ts'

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
