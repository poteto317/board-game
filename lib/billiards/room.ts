import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {failure,type Command,type Row} from '../roomHttp.ts'
import {tableRequest,tableSeat,type Seats} from '../tableRoom.ts'
import {act,newRound,type Round} from './session.ts'

export type BilliardsRoom=Round&Seats&{bl:1}

export function createBilliards(hostPlayer?:Player,invited?:Player):BilliardsRoom{
  return {bl:1,table:newResultId(),hostPlayer,invited,...newRound(1)}
}

export function billiardsSnapshot(row:Row,r:BilliardsRoom,id:string){
  return {bl:r.bl,...tableSeat(row,r,id),game:r.game,board:r.match,last:r.last,tick:false}
}
export type BilliardsSnapshot=ReturnType<typeof billiardsSnapshot>

export async function billiardsRequest(db:D1Database,row:Row,r:BilliardsRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.bl!==1)return failure('update',409)
  return tableRequest(db,row,r,cmd,id,profile,now,act,billiardsSnapshot)
}
