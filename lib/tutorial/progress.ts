import type {Lesson} from './model.ts'

export const tutorialPrefix='banbiyori-tutorial-v1-'
export function validProgress(data:unknown):data is string[]{
  return Array.isArray(data)&&data.length<=100&&
    data.every(id=>typeof id==='string'&&/^[a-z][a-z0-9-]{0,39}$/.test(id))&&new Set(data).size===data.length
}

export function firstOpen(lessons:Pick<Lesson,'id'>[],done:string[]):number{
  return lessons.findIndex(l=>!done.includes(l.id))
}

// Evaluate with the original progress so a replay can continue past question one.
export function toSummary(lessons:Pick<Lesson,'id'>[],done:string[],at:number):boolean{
  if(at===lessons.length-1)return true
  return !done.includes(lessons[at].id)&&lessons.every((l,i)=>i===at||done.includes(l.id))
}
