import {isMainThread,parentPort} from 'node:worker_threads'
import {duel} from './match.mjs'
import {drawOpponent} from './rating.mjs'

// A task is a closed range of trial numbers. Its answer lists the score of
// both colours for each trial, in order.
export function runBatch(player,{type,pair,panel,key,limits,from,count,board}){
  return Array.from({length:count},(_,i)=>{
    const n=from+i
    if(type==='direct')return duel(player,...pair,key,n,limits,undefined,board)
    const opponent=drawOpponent(key,n,panel.length)
    // Both players meet the same opponent with the same random streams.
    return [opponent,duel(player,pair[0],panel[opponent],key,n,limits),duel(player,pair[1],panel[opponent],key,n,limits)]
  })
}

export function serveBatches(player){
  if(!isMainThread)parentPort.on('message',task=>{
    const start=performance.now(),rows=runBatch(player,task)
    parentPort.postMessage(task.timed?{rows,seconds:(performance.now()-start)/1000}:rows)
  })
}
