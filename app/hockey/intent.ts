import type {RinkAction,RinkMove} from '../../lib/hockey/session.ts'
import type {HockeySnapshot} from '../../lib/hockey/room.ts'

export type Intent=Exclude<RinkAction,'watch'>
export type Control={type:Intent;round:number;run:number}
type Phase=Pick<HockeySnapshot,'seat'|'status'|'round'|'run'|'pausedBy'|'finished'>

// A recovery read can acknowledge a lost quit. Preserve an unseen result
// and never dismiss a different match or a run resumed on another device.
export function confirmedExit(pending:Control|undefined,before:Phase,next:Phase){
  return pending?.type==='quit'&&next.status==='closed'&&
    pending.round===next.round&&pending.run===next.run&&(!!before.finished||!next.finished)
}

// A read after a lost response can be for a newer run. Never resubmit a
// stale quit on it. A queued control is distinct from the in-flight object.
export function afterReply(pending:Control|undefined,sent:RinkMove|undefined,before:Phase,next:Phase){
  if(!pending||pending===sent||pending.round!==next.round||next.status==='closed')return
  if(before.status!=='over'&&next.status==='over')return
  if(pending.run===next.run)return pending
  if(next.run!==pending.run+1)return
  const stopping=sent?.type==='pause'&&next.status==='paused'&&next.pausedBy===next.seat
  const starting=before.status!=='playing'&&next.status==='playing'
  if(pending.type==='quit'&&stopping||pending.type==='pause'&&starting)
    return {...pending,run:next.run}
}
