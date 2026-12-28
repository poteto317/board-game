import type {DaifugoSnapshot} from './room.ts'

// A later result, a different player, or a non-vote update needs a fresh
// decision. A strictly growing set of other seats also bounds the retries.
export function canRenewVote(before:DaifugoSnapshot,after:DaifugoSnapshot){
  const {seat,options,record}=before
  const votes=new Set(after.votes)
  return before.code===after.code&&before.table===after.table&&seat===after.seat&&
    before.round===after.round&&!!record&&!record.quit&&record.id===after.record?.id&&
    after.version>before.version&&votes.size>before.votes.length&&votes.size<options.people&&
    !votes.has(seat)&&before.votes.every(i=>votes.has(i))&&
    after.votes.every(i=>Number.isInteger(i)&&i>=0&&i<options.people)
}
