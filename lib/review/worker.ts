import {analyze} from './analyze.ts'
import type {Result} from '../results.ts'
import type {Entry} from './types.ts'

self.onmessage=(event:MessageEvent<Result>)=>{
  const entries:Entry[]=[]
  let next=performance.now()+60
  for(const item of analyze(event.data)){
    entries.push(item)
    if(performance.now()>=next){
      self.postMessage({done:entries.length})
      next=performance.now()+60
    }
  }
  self.postMessage({done:entries.length,entries})
}
