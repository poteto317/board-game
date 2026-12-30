import {suspendedKey} from './suspended.ts'
import {unoGuestKeyPattern} from '../uno/clientBridge.ts'

const gameRecordKey=new RegExp('^banbiyori-(?:result|bowling|billiards|'+unoGuestKeyPattern+'memory|speed|tag|hockey|hk-film|drill(?:-stats|-seat)?)-v1-')

// This list refers exclusively to keys on the device. Account books use
// some of the same names on the server and must never be passed here.
export function guestRecordKey(key:string){
  return suspendedKey(key)||key==='banbiyori-seat-v1'||/^seat-\d{6}$/.test(key)||
    gameRecordKey.test(key)||
    key==='banbiyori-drill-daily-v1-last'||
    /^banbiyori-(?:tutorial|drill-daily)-v1-(?:reversi|chess|gomoku|go|shogi)$/.test(key)||
    /^banbiyori-mj-v1-(?:(?:shared|cpu|practice|coach|study|lessons)$|result-|seat-)/.test(key)
}

function clearKeys(){
  let ok=true
  try{
    const keys:string[]=[]
    // Deleting during iteration would shift the remaining indices.
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i)
      if(key&&guestRecordKey(key))keys.push(key)
    }
    for(const key of keys){
      try{localStorage.removeItem(key)}catch{ok=false}
    }
  }catch{return false}
  return ok
}

export function clearGuestRecords(blocked?:()=>void):Promise<boolean>{
  const keysCleared=clearKeys()
  return new Promise(resolve=>{
    try{
      const request=indexedDB.deleteDatabase('banbiyori-results')
      request.onblocked=()=>blocked?.()
      request.onerror=()=>resolve(false)
      request.onsuccess=()=>resolve(keysCleared)
    }catch{resolve(false)}
  })
}
