import {square,type Action,type Position} from './game.ts'
import {moveText,pieceNames} from './notation.ts'
import {shogiSquare,shogiPromotion,symbols} from './shogi.ts'
import type {Hint} from './hint/types.ts'
import type {Entry} from './review/types.ts'

// A location is always a logical board index. Rotation is applied only
// when painting. A repeated mention, even on another line, has one symbol.
export const symbolsByRole={
  target:{color:'#57ffce',name:'緑の丸'},
  origin:{color:'#ffda70',name:'黄色の三角'},
  reply:{color:'#ff9970',name:'オレンジのひし形'},
  played:{color:'#d6baff',name:'紫の四角'},
  star:{color:'#82d8ff',name:'水色の星'},
  cross:{color:'#ff9cc9',name:'ピンクの十字'},
  heart:{color:'#fbadac',name:'赤いハート'},
  hex:{color:'#dfff80',name:'黄緑の六角形'},
} as const
export type Shape=keyof typeof symbolsByRole
export type Spot={index:number;code:string;shape:Shape}
export type Places=Map<number,Spot>

export function coordinate(pos:Position,index:number){
  if(pos.kind==='shogi')return shogiSquare(index)
  if(pos.kind==='chess')return square(index)
  return moveText(pos,{to:index})
}

// Use the game's own notation tables (Go skips I, Gomoku includes I).
// Match a complete coordinate only, never a turn, score, stone count or
// a partial number. The engine and historical records keep their notation.
const tables=new Map<string,Map<string,number>>()
export function parts(pos:Position,text:string){
  const key=pos.kind+pos.cells.length
  let lookup=tables.get(key)
  if(!lookup){
    lookup=new Map(pos.cells.map((_,i)=>[coordinate(pos,i),i]))
    tables.set(key,lookup)
  }
  const tokens:(number|string)[]=[]
  const pattern=pos.shogi?/[1-9][一二三四五六七八九]/gu:/[A-Za-z][0-9]+/gu
  let offset=0
  for(const m of text.matchAll(pattern)){
    const start=m.index!,end=start+m[0].length
    const index=lookup.get(m[0])
    if(index===undefined||/[A-Za-z0-9]/.test(text[start-1]??'')||/[A-Za-z0-9]/.test(text[end]??''))continue
    if(offset<start)tokens.push(text.slice(offset,start))
    tokens.push(index);offset=end
  }
  if(offset<text.length)tokens.push(text.slice(offset))
  return tokens
}

const shapes=Object.keys(symbolsByRole) as Shape[]
function mapPlaces(pos:Position){
  const pins:Places=new Map()
  const used=new Set<Shape>()
  function mark(index?:number,preferred?:Shape){
    if(index===undefined||index<0||index>=pos.cells.length||pins.has(index))return
    const shape=preferred&&!used.has(preferred)?preferred:shapes.find(s=>!used.has(s))
    if(!shape)return
    used.add(shape)
    pins.set(index,{index,code:coordinate(pos,index),shape})
  }
  function explain(text:string){
    for(const part of parts(pos,text))if(typeof part==='number')mark(part)
  }
  return {mark,explain,pins}
}

export function hintPlaces(pos:Position,hint?:Hint,variation?:Action){
  const {mark,explain,pins}=mapPlaces(pos)
  if(!hint)return pins
  mark(hint.move.to,'target')
  mark(hint.move.from,'origin')
  explain(hint.goal)
  explain(hint.reason)
  // Add the current variation last, keeping the original explanation's
  // colours stable when stepping through possible replies.
  if(variation){mark(variation.to,'reply');mark(variation.from,'origin')}
  return pins
}

export function analysisPlaces(pos:Position,entry:Entry){
  const {mark,explain,pins}=mapPlaces(pos)
  mark(entry.move.to,'played')
  mark(entry.better?.to,'target')
  mark(entry.move.from,'origin')
  mark(entry.reply?.to,'reply')
  mark(entry.better?.from)
  mark(entry.reply?.from)
  explain(entry.title);explain(entry.reason);explain(entry.tip)
  return pins
}

export function movePlaces(pos:Position,move?:Action,text='',shape:Shape='target'){
  const {mark,pins,explain}=mapPlaces(pos)
  mark(move?.to,shape)
  mark(move?.from,'origin')
  if(text)explain(text)
  return pins
}

export function moveWords(pos:Position,move:Action){
  if(move.control)return {end:moveText(pos,move)}
  if(move.drop)return {end:'ここに'+symbols[move.drop]+'を打つ'}
  if(move.from===undefined)return {end:pos.kind==='reversi'?'ここに置く':'ここに打つ'}
  const piece=pos.cells[move.from][1]
  if(pos.shogi){
    const end=move.promotion?'ここで成る':shogiPromotion(pos,move.from,move.to)==='choice'?'ここで成らない':'ここへ'
    return {start:symbols[piece],end}
  }
  if(piece==='k'&&Math.abs(move.from-move.to)===2)return {start:'キング',end:'キャスリング'}
  return {start:pieceNames[piece],end:move.promotion?pieceNames[move.promotion]+'に昇格':'ここへ'}
}

// Shogi writes the destination first and puts the origin in brackets.
// When diagrams replace notation, read in the same direction as the arrow.
export function spokenLine(pos:Position,text:string){
  if(!pos.shogi)return text
  return text.replace(/([1-9][一二三四五六七八九])([玉王金銀桂香歩角飛全圭杏と馬龍])(不成|成)?（([1-9][一二三四五六七八九])）/gu,
    (_,to,piece,promotion,from)=>from+'の'+piece+' → '+to+(promotion==='成'?'（成る）':promotion?'（成らない）':''))
    .replace(/([1-9][一二三四五六七八九])([金銀桂香歩角飛])打/gu,'$2打（$1）')
}

export function pointXY(index:number,n:number,reverse:boolean){
  const logical=reverse?n*n-1-index:index
  return [logical%n+.5,Math.floor(logical/n)+.5] as const
}
