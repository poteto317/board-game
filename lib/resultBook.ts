import {activeBook} from './player/book.ts'

/** Immutable scores, one book entry per match, keyed by a prefix and the match ID. */
export function resultBook<T extends {id:string}>(prefix:string,isResult:(value:unknown)=>value is T,parse:(raw:unknown)=>T|undefined){
  function status(row:T){
    const book=activeBook(),key=prefix+row.id
    if(!book||!isResult(row)||book.hasConflict(key))return 'conflict'
    const raw=book.read(key)
    if(raw===null)return 'missing'
    const current=parse(raw)
    if(!current||Object.entries(row).some(([k,v])=>current[k as keyof T]!==v))return 'conflict'
    if(!book.changed(key))return 'saved'
    return book.state.sync==='retry'?'retry':'saving'
  }
  function save(row:T){
    const now=status(row)
    if(now==='missing')return !!activeBook()?.write(prefix+row.id,JSON.stringify(row))
    return now!=='conflict'
  }
  function read(){
    const book=activeBook()
    if(!book)return []
    const rows=new Map<string,T>()
    for(const raw of book.values(prefix)){
      const r=parse(raw)
      if(r&&book.read(prefix+r.id)===raw)rows.set(r.id,r)
    }
    return [...rows.values()]
  }
  return {status,save,read}
}
