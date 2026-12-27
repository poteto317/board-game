import type {GameKind} from '../game.ts'
import {activeBook} from '../player/book.ts'
import {read,readPersisted,temporary,write} from '../training/cache.ts'
import {storageKey} from '../mahjong/validation.ts'
import {allCourses} from './courses.ts'
import {tutorialPrefix,validProgress} from './progress.ts'

const progressKey=(kind:GameKind)=>kind==='mahjong'?storageKey('lessons'):tutorialPrefix+kind

function parse(raw:string|null):string[]{
  try{
    const entries=JSON.parse(raw??'[]')
    if(validProgress(entries))return entries
  }catch{}
  return []
}

function readIds(kind:GameKind){
  const key=progressKey(kind)
  const latest=parse(read(key))
  // Another tab may have advanced the course while local writes were denied.
  return temporaryDone(kind)?[...new Set([...latest,...parse(readPersisted(key))])]:latest
}

function visible(kind:GameKind,ids:string[]){
  return ids.filter(id=>allCourses[kind].some(l=>l.id===id))
}

export function readDone(kind:GameKind):string[]{
  return visible(kind,readIds(kind))
}

function writeDone(kind:GameKind,done:string[]):boolean{
  return validProgress(done)&&write(progressKey(kind),JSON.stringify(done))
}

// An older app can see completion IDs added by a newer version. Keep them
// when writing and count only lessons this installation can actually show.
function merge(kind:GameKind,stored:string[],session:string[],id:string){
  const ids=new Set([...stored,...session])
  const before=visible(kind,[...ids])
  ids.add(id)
  const all=[...ids]
  return {before,after:visible(kind,all),all}
}

export function completeLesson(kind:GameKind,session:string[],id:string){
  const {before,after,all}=merge(kind,readIds(kind),session,id)
  return {before,after,saved:writeDone(kind,all)}
}

export function progressConflict(kind:GameKind){
  return activeBook()?.hasConflict(progressKey(kind))??false
}

export function temporaryDone(kind:GameKind){
  return !activeBook()&&temporary(progressKey(kind))
}
