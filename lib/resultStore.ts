import {activeBook} from './player/book.ts'
import {validResult,type Result} from './results.ts'

export const pendingPrefix='banbiyori-result-v1-'
export function parsePending(raw:string|null){
  if(!raw)return null
  try{
    const data:unknown=JSON.parse(raw)
    return validResult(data)?data:null
  }catch{return null}
}

// Only the authenticated book owns a history. The guest end screen uses
// the match still being displayed and never stages a copy in Web Storage.
export function saveResult(r:Result){
  const player=activeBook()
  if(!player||!validResult(r))return false
  return player.write(pendingPrefix+r.id,JSON.stringify(r))
}
export function loadResults(){
  const rows=(activeBook()?.values(pendingPrefix)??[]).map(parsePending).filter((r):r is Result=>!!r)
  return {rows}
}
