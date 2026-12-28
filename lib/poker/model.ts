import {validCards} from './cards.ts'
import type {Award} from './payout.ts'

export const chips=1000,small=10,big=20,maxSeats=6
export const variants={holdem:'テキサスホールデム',draw:'5カードドロー'}
export type Variant=keyof typeof variants
export const stages={preflop:'配札後',flop:'フロップ',turn:'ターン',river:'リバー',draw:'手札交換',final:'交換後',done:'結果'}
export type Stage=keyof typeof stages
export type Move={key:'call'|'check'|'fold'}|{key:'raise';to:number}|{key:'draw';cards:number[]}
export type Entry={
  seat:number;stage:Stage;key:Move['key']|'sb'|'bb'|'bet';amount:number;to:number;allIn:boolean
}
export type Result=Award&{delta:number[];showdown:boolean}
export type Position={
  variant:Variant;count:number;dealer:number;turn:number;stage:Stage
  start:number[];stack:number[];paid:number[];street:number[]
  price:number;lastRaise:number;acted:(number|null)[];folded:boolean[];exchanged:boolean[]
  board:number[];log:Entry[];result?:Result
}
export type Round=Position&{hands:number[][];deck:number[];discard:number[];beforeDraw?:(number[]|null)[]}

export class InvalidMove extends Error{}
export function requireMove(test:unknown):asserts test{
  if(!test)throw new InvalidMove('この操作はできません')
}
export const validCount=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=2&&n<=maxSeats
export const validVariant=(v:unknown):v is Variant=>v==='holdem'||v==='draw'
export function validMove(input:unknown):input is Move{
  if(!input||typeof input!=='object'||Array.isArray(input))return false
  const move=input as Move
  const n=Object.keys(input).length
  switch(move.key){
    case 'call':case 'check':case 'fold':return n===1
    case 'raise':return n===2&&Number.isInteger(move.to)&&move.to>0&&move.to<=chips*maxSeats
    case 'draw':return n===2&&validCards(move.cards)&&move.cards.length<=5
    default:return false
  }
}
export const smallSeat=(p:Position)=>p.count===2?p.dealer:(p.dealer+1)%p.count
export const bigSeat=(p:Position)=>(smallSeat(p)+1)%p.count
export const total=(a:number[])=>a.reduce((n,x)=>n+x,0)
