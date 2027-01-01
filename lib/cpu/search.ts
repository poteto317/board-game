import type {Level} from './level.ts'

export type Options={time?:number;random?:()=>number}
// The page gives up on a worker after 4.5 seconds. Slow devices stop the
// numbered levels of chess, gomoku and Go earlier and use the best move that
// they have found.
export const workerTime=2500
const cutoff=Symbol('budget')

// Only completed iterations are used. This keeps the result valid even
// when a slower device runs out of time halfway through a variation.
export function budget(level:Level,options:Options={},now=()=>performance.now()){
  const random=options.random??Math.random
  const deadline=now()+(options.time??(level==='hard'?840:level==='normal'?255:70))
  const check=()=>{if(now()>=deadline)throw cutoff}
  let completed=0
  function deepen<T>(best:T,first:number,last:number,step:(depth:number,previous:T)=>T){
    for(let depth=first;depth<=last;depth++){
      try{
        check()
        best=step(depth,best)
        completed=depth
      }catch(e){if(e!==cutoff)throw e;break}
    }
    return best
  }
  const pick=<T>(items:T[],limit=items.length)=>items[Math.floor(random()*Math.min(limit,items.length))]
  return {random,level,check,deepen,pick,get completed(){return completed},expired:()=>now()>=deadline}
}
export type Search=ReturnType<typeof budget>
