import {isMainThread,parentPort} from 'node:worker_threads'
import {duel} from './match.mjs'
import {drawOpponent} from './rating.mjs'

// A task is a closed range of trial numbers. Its answer lists the score of
// both colours for each trial, in order.
export function runBatch({type,pair,panel,key,limits,from,count}){
  return Array.from({length:count},(_,i)=>{
    const n=from+i
    if(type==='direct')return duel(...pair,key,n,limits)
    const opponent=drawOpponent(key,n,panel.length)
    // Both players meet the same opponent with the same random streams.
    return [opponent,duel(pair[0],panel[opponent],key,n,limits),duel(pair[1],panel[opponent],key,n,limits)]
  })
}

if(!isMainThread)parentPort.on('message',task=>parentPort.postMessage(runBatch(task)))
