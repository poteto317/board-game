import type {Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {Finish,Mode,Summary} from '../results.ts'
import type {Match} from './match.ts'
import {parse,valid,tagPrefix,type TagResult} from './result.ts'
export {tagPrefix,type TagResult} from './result.ts'

export function resultFor(m:Match,seat:number,level:TagResult['level'],finish:Finish):TagResult|undefined{
  const r=m.runners[seat]
  if(m.tick!==m.limit||!r)return
  return {...finish,...m.options,actor:r.actor,players:m.runners.length,level,tags:r.tags,won:m.it!==seat}
}
export function storedTag(row:TagResult){
  const previous=parse(activeBook()?.read(tagPrefix+row.id)??null)
  return !!previous&&Object.entries(row).every(([k,v])=>previous[k as keyof TagResult]===v)
}
export function tagSaveStatus(row:TagResult|null){
  const book=activeBook()
  if(!book||!row||book.hasConflict(tagPrefix+row.id)||!storedTag(row))return 'failed'
  if(!book.changed(tagPrefix+row.id))return 'saved'
  return book.state.sync==='retry'?'retry':'saving'
}
export function saveTag(row:TagResult){
  const book=activeBook()
  if(!book||!valid(row))return false
  const key=tagPrefix+row.id
  if(book.hasConflict(key))return false
  const raw=book.read(key)
  if(raw===null)return book.write(key,JSON.stringify(row))
  return storedTag(row)
}
export function readTag(mode?:Mode){
  const book=activeBook()
  if(!book)return []
  const rows=new Map<string,TagResult>()
  for(const raw of book.values(tagPrefix)){
    const r=parse(raw)
    if(r&&(!mode||mode===(r.level==='online'?'online':'cpu'))&&book.read(tagPrefix+r.id)===raw)rows.set(r.id,r)
  }
  return [...rows.values()].sort((a,b)=>b.at-a.at)
}
export function tagSummary(rows:TagResult[],level?:Level):Summary{
  const matches=level?rows.filter(r=>r.level===level):rows
  const played=matches.length,wins=matches.filter(r=>r.won).length
  return {played,wins,losses:played-wins,draws:0,rate:played?wins/played:null}
}
