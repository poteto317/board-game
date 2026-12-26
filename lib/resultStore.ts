import {activeBook} from './player/book.ts'
import {validResult,type Result} from './results.ts'

export const pendingPrefix='banbiyori-result-v1-'
const table='matches'
let connection:Promise<IDBDatabase>|undefined

function database(){
  if(!connection){
    connection=new Promise<IDBDatabase>((resolve,reject)=>{
      const open=indexedDB.open('banbiyori-results',1)
      open.onupgradeneeded=()=>{open.result.createObjectStore(table,{keyPath:'id'})}
      open.onsuccess=()=>{
        const db=open.result
        db.onversionchange=()=>{db.close();connection=undefined}
        db.onclose=()=>{connection=undefined}
        resolve(db)
      }
      open.onerror=()=>reject(open.error)
      open.onblocked=()=>reject(new Error('Results database is blocked'))
    })
    connection.catch(()=>{connection=undefined})
  }
  return connection
}
export function parsePending(raw:string|null){
  if(!raw)return null
  try{
    const data:unknown=JSON.parse(raw)
    return validResult(data)?data:null
  }catch{return null}
}

// Store each result separately so unrelated games in two tabs do not
// overwrite a shared aggregate. The first committed result for an ID wins.
async function commit(rows:Result[]){
  const db=await database()
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(table,'readwrite')
    const store=tx.objectStore(table)
    tx.oncomplete=()=>resolve()
    tx.onabort=()=>reject(tx.error)
    for(const r of rows){
      const exists=store.getKey(r.id)
      exists.onsuccess=()=>{if(exists.result===undefined)store.add(r)}
    }
  })
}
function clearPending(rows:Result[]){
  try{for(const r of rows)localStorage.removeItem(pendingPrefix+r.id)}catch{}
}
export async function saveResult(r:Result){
  if(!validResult(r))return false
  const player=activeBook()
  if(player)return player.write(pendingPrefix+r.id,JSON.stringify(r))
  // Stage synchronously before awaiting IndexedDB. If the page is closed
  // immediately or IndexedDB is disabled, this copy remains readable.
  let staged=false
  try{
    const key=pendingPrefix+r.id
    if(!parsePending(localStorage.getItem(key)))localStorage.setItem(key,JSON.stringify(r))
    staged=true
  }catch{}
  try{
    await commit([r])
    clearPending([r])
    return true
  }catch{return staged}
}
export async function loadResults(){
  const player=activeBook()
  if(player){
    const rows=player.values(pendingPrefix).map(parsePending).filter((r):r is Result=>!!r)
    return {rows,readable:true}
  }
  const pending:Result[]=[]
  let readable=false
  try{
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(!key?.startsWith(pendingPrefix))continue
      const r=parsePending(localStorage.getItem(key))
      if(r&&key===pendingPrefix+r.id)pending.push(r)
    }
    readable=true
  }catch{}
  try{
    const db=await database()
    const rows=await new Promise<Result[]>((resolve,reject)=>{
      const all=db.transaction(table,'readonly').objectStore(table).getAll()
      all.onsuccess=()=>resolve(all.result.filter(validResult))
      all.onerror=()=>reject(all.error)
    })
    if(pending.length)void commit(pending).then(()=>clearPending(pending)).catch(()=>{})
    return {rows:[...rows,...pending],readable:true}
  }catch{return {rows:pending,readable}}
}
