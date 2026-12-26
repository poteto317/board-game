import {activeBook} from '../player/book.ts'

// Keep progress usable for this session if persistent storage is unavailable.
const memory=new Map<string,string>()
export const temporary=(key:string)=>memory.has(key)
export function readPersisted(key:string){
  const player=activeBook()
  if(player)return player.read(key)
  try{return localStorage.getItem(key)}catch{return null}
}
export function read(key:string){
  if(memory.has(key)&&!activeBook())return memory.get(key)!
  return readPersisted(key)
}
export function write(key:string,value:string){
  const player=activeBook()
  if(player)return player.write(key,value||null)
  try{
    if(value)localStorage.setItem(key,value)
    else localStorage.removeItem(key)
    memory.delete(key)
    return true
  }catch{
    memory.set(key,value)
    return false
  }
}
