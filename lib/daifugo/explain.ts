import {face,sorted} from './cards.ts'
import {decide,type Advice} from './cpu.ts'
import {legal} from './legal.ts'
import type {Move} from './model.ts'
import type {View} from './view.ts'

export type Commentary={seat:number;reason:string;cards?:number[];target?:number}

export function sameMove(a:Move,b:Move){
  return a.key===b.key&&a.target===b.target&&!!a.decline===!!b.decline&&
    sorted(a.cards??[]).join()===sorted(b.cards??[]).join()
}

// For a CPU show only the cards the player actually sees on the table.
// The player's own suggested hand-offs may be illustrated in solo practice.
export function explain(v:View,advice:Advice,played?:Move):Commentary{
  const {move,reason}=advice
  const alternate=played&&!sameMove(played,move)
  const visible=!v.ask?legal(v,v.hand).find(x=>x.key===move.key):undefined
  const counter=move.key==='fourStop'||move.key==='sevenCounter'
  const bomb=move.key==='bomb'
  const cards=visible?.cards??((played||counter)&&!bomb?move.cards:undefined)
  let tip=''
  if(move.key==='pass')tip='パス'
  else if(move.key==='skip')tip='見送り'
  else if(bomb)tip=move.cards!.map(face).join('・')+'の指定'
  else if(move.decline)tip='革命を見送る出し方'
  else if(played?.decline)tip='革命を起こす出し方'
  else if(move.target!==undefined)tip='下の席の指定'
  else if(cards)tip='下の札'
  const message=alternate?'おすすめは'+tip+'です。':bomb?tip+'です。':''
  return {seat:v.seat,reason:message+reason,cards,target:move.target}
}

export function teach(v:View,played:Move):Commentary{
  return explain(v,decide(v,'hard'),played)
}
