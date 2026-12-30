import {unoOngoingFilter} from '../uno/serverBridge.ts'

// A regular room has one friendship. A tag room can contain three. Keep
// the same exclusion in every INSERT and rematch UPDATE, not just in the UI.
export function ongoingSql(){
  return "json_extract(state,'$.game.outcome') IS NULL"+unoOngoingFilter()
}
// Only rooms with invitations use 'tag' in the friendship index.
// A code-only game is outside the JSON scan used by every friend list.
export const liveOffers=`rooms r JOIN json_each(r.state,'$.offers') o
  WHERE r.friendship='tag' AND r.expires>? AND json_extract(r.state,'$.game.outcome') IS NULL
  AND (json_extract(r.state,'$.started')=0 OR
    json_extract(r.state,'$.started')+json_extract(r.state,'$.options.seconds')*1000>?)
  AND (json_extract(o.value,'$.accepted')=1 OR json_extract(o.value,'$.expires')>?)`
export function availableSql(){
  return `NOT EXISTS(SELECT 1 FROM rooms WHERE friendship=? AND code<>? AND expires>? AND ${ongoingSql()})
  AND NOT EXISTS(SELECT 1 FROM ${liveOffers} AND json_extract(o.value,'$.friend')=?)`
}
export function pairArgs(friend:string,now:number,except=''){
  return [friend,except,now,now,now,now,friend]
}
