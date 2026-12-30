import {validIndex,type Side} from '../../lib/common.ts'
import type {Board,Pair,Play} from '../../lib/speed/match.ts'

export type PickCard={slot:number;card:number;phase:number;tops:Pair<number>}

// Capture both tops at the instant of selection. Do not infer a destination,
// even if only one of them happens to be legal now.
export function pick(b:Board,seat:Side,slot:number):PickCard|null{
  if(!validIndex(slot,4)||b.winner!==null||b.ready[seat])return null
  const card=b.hands[seat][slot]
  if(card==null)return null
  return {slot,card,phase:b.phase,tops:[...b.piles]}
}

export function target(p:PickCard,pile:Side):Play{
  return {slot:p.slot,card:p.card,pile,top:p.tops[pile],phase:p.phase}
}

export function shortcut(key:string,duo:boolean,seat:Side):{seat:Side;slot?:number;pile?:Side}|null{
  if(key==='ArrowLeft'||key==='ArrowRight')return {seat,pile:key==='ArrowLeft'?0:1}
  if(key.length!==1)return null
  const slot='1234'.indexOf(key)
  if(slot>=0)return {seat,slot}
  if(!duo)return null
  const k=key.toLowerCase()
  if(k==='a'||k==='d')return {seat:1,pile:k==='a'?0:1}
  const far='qwer'.indexOf(k)
  return far<0?null:{seat:1,slot:far}
}
