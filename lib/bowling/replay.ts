import type {Frame} from './physics.ts'

export type Cue='roll'|'pin'|null
const down=(frame:Frame)=>frame.pins.filter(p=>p?.down).length

/** The sound a replay makes on reaching frame i. */
export function cueAt(frames:Frame[],i:number):Cue{
  if(i<1||i>=frames.length)return null
  if(down(frames[i])>down(frames[i-1]))return 'pin'
  return i===1?'roll':null
}
