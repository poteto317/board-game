import {Worker} from 'node:worker_threads'

function execute(worker,task){
  return new Promise((resolve,reject)=>{
    function clear(){
      worker.off('message',receive)
      worker.off('error',fail)
      worker.off('exit',stop)
    }
    function fail(error){clear();reject(error)}
    function stop(code){fail(Error('Experiment worker exited before responding ('+code+')'))}
    function receive(value){clear();resolve(value)}
    worker.once('error',fail)
    worker.once('exit',stop)
    worker.once('message',receive)
    worker.postMessage(task)
  })
}

// Workers receive closed trial ranges. Only the parent can allocate a new
// range or commit a result, including when a long experiment is resumed.
const reversi=new URL('./batches.mjs',import.meta.url)
export async function distribute(jobs,pull,accept,script=reversi){
  if(!Number.isSafeInteger(jobs)||jobs<1)throw Error('Invalid concurrency')
  let failed=false
  async function run(){
    let task=pull()
    if(!task)return
    const worker=new Worker(script)
    try{
      while(task){
        const answer=await execute(worker,task)
        if(failed)return
        accept(answer,task)
        task=pull()
      }
    }catch(e){failed=true;throw e}
    finally{await worker.terminate()}
  }
  await Promise.all(Array.from({length:jobs},run))
}

export async function parallel(tasks,jobs,onResult=()=>{},script=reversi){
  const results=Array(tasks.length)
  let next=0
  await distribute(jobs,()=>next<tasks.length?{...tasks[next],taskNumber:next++}:null,
    (answer,{taskNumber:i})=>{
      results[i]=answer
      onResult(answer,i)
    },script)
  return results
}
