import {activeBook} from '../player/book.ts'
import type {Entry} from '../player/identity.ts'
import {parseTrack,repair,startTry,type Attempt} from '../training/track.ts'
import type {Exercise} from './drill.ts'
import {replayPrefix,resultPrefix} from './records.ts'

export const practicePrefix='banbiyori-poker-v1-drill-'
const pattern=new RegExp('^'+practicePrefix+'[a-f0-9]{32}-[0-5]-([1-9][0-9]{0,3})$')
const fields=['solo','hint','miss','reveal','last','at','fixed','repaired','streak','earlier']
const historyLimit=100

export function practiceKey({record,seat,finding}:Exercise){
  return practicePrefix+record.id+'-'+seat+'-'+finding.step
}

function readTrack(raw:string|null){
  if(typeof raw!=='string'||raw.length>8192)return
  const t=parseTrack(raw)
  if(!t||Object.keys(t).some(k=>!fields.includes(k)))return
  // parseTrack salvages other games' counters when earlier visits are
  // malformed. Do not accept such a payload as a new poker record.
  if(t.earlier?t.earlier.length>historyLimit:'earlier' in JSON.parse(raw))return
  return t
}

export function validPracticeEntry({key,value}:Entry){
  const match=pattern.exec(key)
  return !!match&&Number(match[1])<=1024&&!!readTrack(value)
}

export function progress(item:Exercise){
  const track=readTrack(activeBook()?.read(practiceKey(item))??null)
  if(track)return track.solo||track.hint||track.repaired?'solved':'review'
}

export function unsaved(item:Exercise){
  const book=activeBook(),id=item.record.id
  return !book||book.state.sync==='expired'||book.hasConflict(practiceKey(item))||
    book.hasConflict(resultPrefix+id)||book.hasConflict(replayPrefix+id)
}

export type Visit={answer:Attempt;at?:number}

// Keep the immediate result of a failed write even if it does not cause
// a book conflict. A conflict can also arrive after moving on.
export function visitFailed(item:Exercise,visit:Visit){
  return visit.at===undefined||unsaved(item)
}

export function recordVisit(item:Exercise|undefined,answer:Attempt,first?:Visit):Visit{
  if(!first)return {answer,at:item?remember(item,answer):undefined}
  if(!item||first.at===undefined||answer==='reveal'||answer==='miss')return first
  const at=remember(item,answer,first.at)
  return at===undefined?{answer:first.answer}:first
}

// Only the first submission starts a visit. A later correct answer can
// repair that same visit, never a subsequent visit on another screen.
export function remember(item:Exercise,answer:Attempt,first?:number){
  const book=activeBook()
  if(!book||unsaved(item))return
  const key=practiceKey(item),raw=book.read(key),previous=readTrack(raw)
  if(raw!==null&&!previous)return
  if(first!==undefined&&previous?.at!==first)return
  const next=first===undefined||!previous?startTry(previous,answer,Date.now()):
    answer==='solo'||answer==='hint'?repair(previous,first):previous
  if(next===previous)return first
  if(next.earlier)next.earlier=next.earlier.slice(-historyLimit)
  const value=JSON.stringify(next)
  if(validPracticeEntry({key,value,revision:0})&&book.write(key,value))return next.at
}
