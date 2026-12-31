import {isMainThread,parentPort} from 'node:worker_threads'
import {duel,pairedDuels} from './match.mjs'
import {stratum,contrast} from './sampling.mjs'
import {newEdge,observe,trialKey,drawOpponent} from './rating.mjs'

export function runBatch({kind,plan,id,index,from,count,pair,stage,k}){
  const {seed,panel,limits}=plan
  if(kind==='direct'){
    return duel(...pair,seed+'/direct/'+pair.join('/'),0,limits)
  }
  if(kind==='pilot'||kind==='stratum'){
    const vs=panel.map((op,i)=>{
      const row=Array(9).fill(0)
      for(let n=from;n<from+count;n++){
        const key=kind==='pilot'?seed+'/pilot/'+i:seed+'/stratum/'+stage+'/'+k+'/'+i
        const tickets=kind==='stratum'?stratum(key,n,k):undefined
        const [b,w]=duel(id,op,key,n,limits,undefined,tickets)
        row[b*3+w]++
      }
      return row
    })
    return {id,vs}
  }
  if(kind==='crown'){
    const bins=Array(9).fill(0)
    for(let n=from;n<from+count;n++){
      const [b,w]=duel(...pair,seed,n,limits)
      bins[b*3+w]++
    }
    return {vs:[bins]}
  }
  if(kind==='compare'){
    const edge={vs:panel.map(()=>Array(81).fill(0))}
    const {draw}=contrast(...pair)
    for(let n=from;n<from+count;n++){
      const j=drawOpponent(seed,n,panel.length)
      const [lower,upper]=pairedDuels(pair,panel[j],seed,n,limits,draw(seed,n))
      observe(edge,j,lower,upper)
    }
    return edge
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
