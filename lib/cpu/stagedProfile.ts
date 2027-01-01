import type {Level,strategyFields,Strength} from './level.ts'

type Field=Exclude<typeof strategyFields[number],'reversiId'>
export type Profile={
  field:Field
  index:(id:string)=>number
  strength:(id:string)=>Strength
  stageOf:(n:number,draw:number)=>number
}

// An ID is a prefix and a number. Dividing the number by the interval picks
// a stage, and the rest is how often the next stage plays instead. The last
// stage has no next.
export function stagedProfile({field,prefix,stages,interval}:{field:Field;prefix:string;stages:readonly {level:Level}[];interval:number}):Profile{
  function index(id:string){
    const n=Number(id.slice(prefix.length))
    if(!Number.isInteger(n)||n<0||n>(stages.length-1)*interval||id!==prefix+n)
      throw RangeError('Unknown CPU policy: '+id)
    return n
  }
  return {
    field,index,
    // Older clients and the bot colours only know the three original levels.
    // The category belongs to the strategy, not to its place in a ranking.
    strength(id){
      if(id==='easy'||id==='normal'||id==='hard')return {level:id}
      return {level:stages[Math.floor(index(id)/interval)].level,[field]:id}
    },
    stageOf(n,draw){
      const stage=Math.floor(n/interval)
      return stage+(draw*interval<n%interval?1:0)
    }
  }
}
