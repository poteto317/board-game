import {activeBook} from '../player/book.ts'

// Keep progress usable for this session if persistent storage is unavailable.
const memory=new Map<string,{value:string;prior:string|null}>()
export const temporary=(key:string)=>memory.has(key)
export function readPersisted(key:string){
  const player=activeBook()
  if(player)return player.read(key)
  try{return localStorage.getItem(key)}catch{return null}
}
export function read(key:string){
  if(memory.has(key)&&!activeBook())return memory.get(key)!.value
  return readPersisted(key)
}
// For single-slot saves a later write by another tab supersedes the local
// copy. Progress journals still use read() and merge the two sets of answers.
export function currentTemporary(key:string){
  const local=memory.get(key)
  return !!local&&!activeBook()&&local.prior===readPersisted(key)
}
// Memory can belong to a different game than the last successful write in
// another tab. Check each copy separately, including when retrying a delete.
export function removeMatching(key:string,matches:(value:string)=>boolean){
  try{
    const player=activeBook()
    if(player){
      const stored=player.read(key)
      return !stored||!matches(stored)||player.write(key,null)
    }
    const stored=localStorage.getItem(key)
    if(stored&&matches(stored))localStorage.removeItem(key)
    const local=memory.get(key)?.value
    if(local!==undefined&&(!local||matches(local)))memory.delete(key)
    return true
  }catch{return false}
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
    memory.set(key,{value,prior:readPersisted(key)})
    return false
  }
}
