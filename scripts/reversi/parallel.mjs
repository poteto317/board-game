import {Worker} from 'node:worker_threads'

// Workers receive closed trial ranges. Merge results in the original batch
// order, independent of core count or which side finished first.
export async function parallel(tasks,jobs,onResult=()=>{}){
  if(!Number.isSafeInteger(jobs)||jobs<1)throw Error('Invalid concurrency')
  const results=Array(tasks.length)
  let next=0
  async function run(){
    const worker=new Worker(new URL('./batches.mjs',import.meta.url))
    try{
      while(next<tasks.length){
        const i=next++
        results[i]=await new Promise((resolve,reject)=>{
          worker.once('error',reject)
          worker.once('message',answer=>{
            worker.removeListener('error',reject)
            resolve(answer)
          })
          worker.postMessage(tasks[i])
        })
        onResult(results[i],i)
      }
    }finally{await worker.terminate()}
  }
  await Promise.all(Array.from({length:Math.min(jobs,tasks.length)},run))
  return results
}
