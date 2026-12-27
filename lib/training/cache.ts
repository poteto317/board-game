import {activeBook} from '../player/book.ts'

// Scratch space for the questions currently open. Never import a guest
// journal into a newly opened account, even when a value is missing there.
const practice=new Map<string,string>()
export function clearGuestPractice(){
  const changed=practice.size>0
  practice.clear()
  return changed
}
export function read(key:string){
  const player=activeBook()
  return player?player.read(key):practice.get(key)??null
}
export function write(key:string,value:string){
  const player=activeBook()
  if(player)return player.write(key,value||null)
  if(value)practice.set(key,value)
  else practice.delete(key)
  return true
}
