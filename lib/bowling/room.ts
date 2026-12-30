import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {failure,type Command,type Row} from '../roomHttp.ts'
import {tableRequest,tableSeat,type Seats} from '../tableRoom.ts'
import {act,newRound,type Round} from './session.ts'

export type BowlingRoom=Round&Seats&{bw:1}

export function createBowling(hostPlayer?:Player,invited?:Player):BowlingRoom{
  return {bw:1,table:newResultId(),hostPlayer,invited,...newRound(1)}
}

export function bowlingSnapshot(row:Row,r:BowlingRoom,id:string){
  return {bw:r.bw,...tableSeat(row,r,id),game:r.game,board:r.match,last:r.last,tick:false}
}
export type BowlingSnapshot=ReturnType<typeof bowlingSnapshot>

export async function bowlingRequest(db:D1Database,row:Row,r:BowlingRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.bw!==1)return failure('update',409)
  return tableRequest(db,row,r,cmd,id,profile,now,act,bowlingSnapshot)
}
