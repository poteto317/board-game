import type {Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {Entry} from '../player/identity.ts'
import {replay,validTape,type Tape} from './replay.ts'
import {sameResult,validResult as valid,type PokerResult} from './result.ts'

export type {PokerResult} from './result.ts'
export const resultPrefix='banbiyori-poker-v1-result-'
export const replayPrefix='banbiyori-poker-v1-replay-'
const limit=32768
export function replaySummary(value:string|null):PokerResult|null{
  if(typeof value!=='string'||value.length>limit)return null
  try{
    const tape:unknown=JSON.parse(value)
    return validTape(tape)?tape.result:null
  }catch{return null}
}
export function validReplayEntry(e:Entry){
  const result=e.revision===0&&replaySummary(e.value)
  return !!result&&e.key===replayPrefix+result.id
}
export function validPokerEntry(e:Entry){
  if(e.revision!==0||typeof e.value!=='string'||e.value.length>512)return false
  try{
    const r=JSON.parse(e.value)
    return valid(r)&&e.key===resultPrefix+r.id
  }catch{return false}
}
function matches(raw:string,r:PokerResult){
  try{
    const previous=JSON.parse(raw)
    return valid(previous)&&sameResult(previous,r)
  }catch{return false}
}

// Only for entries already validated by validReplayEntry. Use the same
// comparison for the server-side write and the owner's history.
export function replayRequirement(e:Entry){
  if(!e.key.startsWith(replayPrefix))return
  const {result}=JSON.parse(e.value!) as Tape
  return {key:resultPrefix+result.id,matches:(raw:string)=>matches(raw,result)}
}

// Keep legacy scores independently readable. A tab that only has the
// score can be joined by a newer one with a complete, identical record.
export function recordResult(r:PokerResult,tape?:Tape){
  const book=activeBook()
  if(!book)return true
  if(!valid(r))return false
  const key=resultPrefix+r.id,old=book.read(key)
  if(old===null?!book.write(key,JSON.stringify(r)):!matches(old,r))return false
  if(tape===undefined)return true
  if(!validTape(tape,r))return false
  const replayKey=replayPrefix+r.id,value=JSON.stringify(tape)
  const previous=book.read(replayKey)
  return value.length<=limit&&(previous===null?book.write(replayKey,value):previous===value)
}

export function storedReplay(id:string){
  return activeBook()?.read(replayPrefix+id)??null
}

export function readReplay(r:PokerResult){
  const book=activeBook()
  const summary=book?.read(resultPrefix+r.id)
  if(!summary||!matches(summary,r))return null
  const value=storedReplay(r.id)
  if(!value||value.length>limit)return null
  try{return replay(JSON.parse(value),r)}catch{return null}
}
export function readResults():PokerResult[]{
  const book=activeBook()
  if(!book)return []
  const results=new Map<string,PokerResult>()
  for(const raw of book.values(resultPrefix)){
    if(!raw)continue
    try{
      const r=JSON.parse(raw)
      if(valid(r)&&book.read(resultPrefix+r.id)===raw)results.set(r.id,r)
    }catch{}
  }
  return [...results.values()].sort((a,b)=>b.at-a.at)
}

export function summary(rows:PokerResult[],level?:Level){
  const all=rows.filter(r=>!level||r.level===level)
  const played=all.length,wins=all.filter(r=>r.delta>0).length,draws=all.filter(r=>!r.delta).length
  return {played,wins,draws,losses:played-wins-draws,rate:played!==draws?wins/(played-draws):null}
}
