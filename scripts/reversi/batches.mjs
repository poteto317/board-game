import {isMainThread,parentPort} from 'node:worker_threads'
import {duel} from './match.mjs'
import {newEdge,observe,trialKey,drawOpponent} from './rating.mjs'

export function runBatch({kind,plan,id,index,from,count,pair}){
  const {seed,panel,limits}=plan
  if(kind==='direct'){
    return duel(...pair,seed+'/direct/'+pair.join('/'),0,limits)
  }
  if(kind==='pilot'){
    const vs=panel.map((op,i)=>{
      const row=Array(9).fill(0)
      for(let n=from;n<from+count;n++){
        const [b,w]=duel(id,op,seed+'/pilot/'+i,n,limits)
        row[b*3+w]++
      }
      return row
    })
    return {id,vs}
  }
  if(kind!=='verify')throw Error('Unknown experiment')
  const edge=newEdge(plan,index)
  const key=trialKey(plan,index,edge.round)
  for(let n=from;n<from+count;n++){
    const j=drawOpponent(key,n,panel.length)
    const play=id=>duel(id,panel[j],key,n,limits)
    observe(edge,j,play(edge.pair[0]),play(edge.pair[1]))
  }
  return edge
}

if(!isMainThread)parentPort.on('message',task=>parentPort.postMessage(runBatch(task)))
