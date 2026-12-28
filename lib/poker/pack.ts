import {exercises,type Exercise} from './drill.ts'
import {readReplay,storedReplay,type PokerResult} from './records.ts'
import {analyze} from './review.ts'

export type Batch={checked:number;missing:number;failed:number;analysisFailed:number;items:Exercise[]}

export function* scan(rows:PokerResult[],emit:(batch:Batch)=>void,inspect=analyze):Generator<void,void>{
  let items:Exercise[]=[]
  let checked=0,missing=0,failed=0,analysisFailed=0
  for(const record of rows){
    let game
    try{
      game=readReplay(record)
      if(!game){
        if(storedReplay(record.id)===null)missing++
        else failed++
      }
    }catch{failed++}
    if(game){
      try{
        const findings=yield* inspect(game)
        items=items.concat(exercises(record,game,findings))
      }catch{analysisFailed++}
    }
    // A round already opened from a previous snapshot must stay fixed.
    emit({checked:++checked,missing,failed,analysisFailed,items})
    yield
  }
}
