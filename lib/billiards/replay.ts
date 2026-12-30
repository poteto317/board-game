import type {Balls} from './physics.ts'

export type Cue='strike'|'drop'|null
const count=(balls:Balls)=>balls.filter(Boolean).length

/** The sound a replay makes on reaching frame i. */
export function cueAt(frames:Balls[],i:number):Cue{
  if(i<1||i>=frames.length)return null
  if(count(frames[i])<count(frames[i-1]))return 'drop'
  return i===1?'strike':null
}
