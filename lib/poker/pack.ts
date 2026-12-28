import type {Exercise} from './drill.ts'
import {handConflict} from './practice.ts'
import {readReplay,storedReplay,type PokerResult} from './records.ts'
import {analyze} from './review.ts'
import {handTopics,type HandTopics} from './topics.ts'

export type Batch={checked:number;missing:number;failed:number;analysisFailed:number;conflicts:number;items:Exercise[];hands:HandTopics[]}

export const emptyBatch:Batch={checked:0,missing:0,failed:0,analysisFailed:0,conflicts:0,items:[],hands:[]}

// Both views must distinguish an analysis failure from missing moves.
// A conflict can also arrive after a valid hand has been emitted.
export function scanIssue(b:Batch,lateConflicts=0){
  const conflicts=b.conflicts+lateConflicts
  if(!b.checked||b.failed+b.missing+b.analysisFailed+conflicts<b.checked)return
  if(b.analysisFailed)return '分析を完了できませんでした。'
  if(conflicts)return '同期の競合で'+conflicts+'ハンドを除外しました。画面を読み込み直してください。'
  return '出題に使える手順がありません。'
}

export function joinBatches(base:Batch,page:Batch):Batch{
  return {
    checked:base.checked+page.checked,missing:base.missing+page.missing,
    failed:base.failed+page.failed,analysisFailed:base.analysisFailed+page.analysisFailed,
    conflicts:base.conflicts+page.conflicts,
    items:base.items.concat(page.items),hands:base.hands.concat(page.hands)
  }
}

export function* scan(rows:PokerResult[],emit:(batch:Batch)=>void,inspect=analyze):Generator<void,void>{
  let items:Exercise[]=[],hands:HandTopics[]=[]
  let checked=0,missing=0,failed=0,analysisFailed=0,conflicts=0
  for(const record of rows){
    let game
    if(handConflict(record.id))conflicts++
    else{
      try{
        game=readReplay(record)
        if(!game){
          if(storedReplay(record.id)===null)missing++
          else failed++
        }
      }catch{failed++}
    }
    if(game){
      try{
        const findings=yield* inspect(game)
        const hand=handTopics(record,game,findings)
        hands=hands.concat(hand)
        items=items.concat(hand.spots.map(s=>s.item))
      }catch{analysisFailed++}
    }
    // A round already opened from a previous snapshot must stay fixed.
    emit({checked:++checked,missing,failed,analysisFailed,conflicts,items,hands})
    yield
  }
}
