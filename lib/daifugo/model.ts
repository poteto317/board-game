import {numbers,rank} from './cards.ts'
import type {Rule,Rules} from './rules.ts'

export type Shape='group'|'stairs'|'emperor'|'skipRun'|'cross'
export type Special='spade'|'spade2'|'storm'|'assassin'|'unlock'|'fusion'|'cross'
export type Play={
  cards:number[]
  ranks:number[]
  shape:Shape
  key:string
  special?:Special
}
export type Lock={
  suits?:number[]; required?:number[]; red?:number; gap?:number
  face?:boolean; sealed?:boolean
}
export type Move={key:string;cards?:number[];target?:number;decline?:boolean}
export type Cleared={rule:Rule;owner:number;cards:number[]}
export type Note={seat:number;text:string;cards?:number[];cleared?:Cleared}
export type Position={
  count:number; rules:Rules; turn:number; direction:number
  rev:boolean; back:boolean; frozen:boolean; custom?:number[]
  lock:Lock; pile?:Play; owner?:number; passed:number[]; must?:number
  previous:number[]; winners:number[]; losers:number[]; fallen?:number; resigned:number[]
  order?:number[]; log:Note[]; ply:number
}
export function emptyPosition(count:number,rules:Rules):Position{
  return {count,rules:rules.slice(),turn:0,direction:1,rev:false,back:false,frozen:false,lock:{},
    passed:[],previous:[],winners:[],losers:[],resigned:[],log:[],ply:0}
}
export const reversed=(p:Position)=>p.rev!==p.back
export function strength(p:Position,n:number){
  if(n===16)return p.rev&&p.rules.includes('weakJoker')?-1:13
  const index=p.custom?p.custom.indexOf(n):n-3
  return reversed(p)?12-index:index
}
export function sequence(p:Position){
  return [...numbers,16].sort((a,b)=>strength(p,a)-strength(p,b))
}
export const cardPower=(p:Position,c:number)=>strength(p,rank(c))
export const basis=(p:Position,x:Play)=>x.ranks[reversed(p)?x.ranks.length-1:0]
export const power=(p:Position,x:Play)=>strength(p,basis(p,x))
export function effectCount(p:Position,x:Play,n:number){
  if(p.lock.sealed||x.special&&x.special!=='storm')return 0
  if(x.shape!=='group'&&(x.shape!=='stairs'||!p.rules.includes(n===8?'run8':'runFx')))return 0
  return p.rules.includes('wildFx')?x.ranks.filter(v=>v===n).length:x.cards.filter(c=>rank(c)===n).length
}

export type Job='exchange'|'give'|'trash'|'sevenTrash'|'bomb'|'doom'|'point'|'counter'|
  'salvage'|'zombie'|'raise'|'satan'|'black7'|'pickup'|'galaxy'|'tax'
export type Question={
  kind:Job; count:number; pool?:number[]; targets?:number[]; optional?:boolean; recipient?:number
  diamond?:boolean; foul?:Rule
}
export type Trade={from:number;to:number;count:number;returned?:number[]}
export type Request={seat:number;kind:Job;count:number;pool?:number[]}
export type Flow={actor:number;skip:number;cut?:Rule;next?:number;lead?:number}
export type Round=Position&{
  hands:number[][]; hidden:number[]; discard:number[]; used:number[]
  starter:number; trades:Trade[]; queue:Request[]; ask?:Question; flow?:Flow
  ace?:number; salvagers:number[]
}

export function note(r:Position,seat:number,text:string,cards?:number[],cleared?:Cleared){
  r.log.push({seat,text,...cards?{cards}:{},...cleared?{cleared}:{}})
  if(r.log.length>20)r.log.shift()
}
export class InvalidMove extends Error{
  constructor(){super('この操作はできません。')}
}
export function requireMove(allowed:unknown):asserts allowed{
  if(!allowed)throw new InvalidMove()
}
export function remove(cards:number[],picked:number[]){
  requireMove(new Set(picked).size===picked.length&&picked.every(c=>cards.includes(c)))
  return cards.filter(c=>!picked.includes(c))
}
