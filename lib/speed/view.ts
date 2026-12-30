import type {Side} from '../common.ts'
import type {Row} from '../roomHttp.ts'
import {visible} from './match.ts'
import type {SpeedRoom} from './session.ts'

export type SpeedSnapshot=ReturnType<typeof speedSnapshot>

export function speedSnapshot(row:Row,r:SpeedRoom,id:string,now:number){
  const seat:Side=row.host===id?0:1
  const invitation=row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined
  const {sp,table,game,round,ready,votes,starts,finished}=r
  const status:'over'|'standby'|'countdown'|'playing'=finished?'over':starts===null?'standby':now<starts?'countdown':'playing'
  const board=r.match&&(status==='playing'||status==='over')?visible(r.match):null
  return {sp,table,game,round,ready,votes,starts,finished,seat,board,now,invitation,
    code:row.code,version:row.revision,expires:row.expires,paired:!!row.guest,
    generation:r.controllers[seat],opponent:seat?r.hostPlayer:r.guestPlayer,status} as const
}
