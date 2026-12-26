import type {Kind} from '../game.ts'
import {activeBook} from '../player/book.ts'
import {read,readPersisted,temporary,write} from '../training/cache.ts'
import {courses} from './courses.ts'
import {tutorialPrefix,validProgress} from './progress.ts'

function parse(raw:string|null):string[]{
  try{
    const entries=JSON.parse(raw??'[]')
    if(validProgress(entries))return entries
  }catch{}
  return []
}

function readIds(kind:Kind){
  const key=tutorialPrefix+kind
  const latest=parse(read(key))
  // Another tab may have advanced the course while local writes were denied.
  return temporaryDone(kind)?[...new Set([...latest,...parse(readPersisted(key))])]:latest
}

function visible(kind:Kind,ids:string[]){
  return ids.filter(id=>courses[kind].some(l=>l.id===id))
}

export function readDone(kind:Kind):string[]{
  return visible(kind,readIds(kind))
}

function writeDone(kind:Kind,done:string[]):boolean{
  return validProgress(done)&&write(tutorialPrefix+kind,JSON.stringify(done))
}

// An older app can see completion IDs added by a newer version. Keep them
// when writing and count only lessons this installation can actually show.
function merge(kind:Kind,stored:string[],session:string[],id:string){
  const ids=new Set([...stored,...session])
  const before=visible(kind,[...ids])
  ids.add(id)
  const all=[...ids]
  return {before,after:visible(kind,all),all}
}

export function completeLesson(kind:Kind,session:string[],id:string){
  const {before,after,all}=merge(kind,readIds(kind),session,id)
  return {before,after,saved:writeDone(kind,all)}
}

export function progressConflict(kind:Kind){
  return activeBook()?.hasConflict(tutorialPrefix+kind)??false
}

export function temporaryDone(kind:Kind){
  return !activeBook()&&temporary(tutorialPrefix+kind)
}
