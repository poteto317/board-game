import {play,type Action,type Position,type Side} from '../game.ts'
import {canPractice,hasLine,replayPositions} from '../replay.ts'
import type {Result} from '../results.ts'
import {flagged,same,type Entry} from '../review/types.ts'

export type Focus=Entry&{better:Action}
export type Question={item:Focus}&(
  {record:Result;key:string;sample?:never}|
  {sample:Position;record?:never;key?:never}
)

export function eligible(r:Result){
  return hasLine(r)&&r.ply>(r.line?.start?.ply??0)
}

// Shared games have no player identity. Only an explicit seat selection
// identifies a player for that one game. Automatic passes and Go scoring
// mean that the parity of a move number cannot identify its author.
export function collect(record:Result,entries:Entry[],chosen?:Side):Question[]{
  const side=record.mode==='shared'?chosen:record.side
  if(side===undefined||!eligible(record))return []
  const problems:Question[]=[]
  for(const e of entries){
    if(e.side!==side||!flagged(e)||!e.better)continue
    const key=record.id+'-'+side+'-'+e.ply
    problems.push({record,key,item:{...e,better:e.better}})
  }
  return problems.sort((a,b)=>Number(b.item.grade==='blunder')-Number(a.item.grade==='blunder')||
    b.item.index-a.item.index)
}

// Keep only compact entries for other questions. Restore the current
// position with hands, ko and repetition state from the exact record.
export function positionOf(q:Question,frames?:Position[]|null):Position|null{
  const {item,record}=q
  const line=record?(frames===undefined?replayPositions(record):frames):undefined
  const pos=q.sample??line?.[item.index-1]
  if(!pos||!canPractice(pos)||pos.ply+1!==item.ply||pos.turn!==item.side||
    (record&&record.mode!=='shared'&&pos.turn!==record.side)||same(item.move,item.better))return null
  try{
    play(pos,item.better)
    const played=play(pos,item.move)
    if(item.reply)play(played,item.reply)
    return pos
  }catch{return null}
}
