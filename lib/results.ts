import {games,type Kind,type Position,type Side} from './game.ts'
import type {Level,Strength} from './cpu/level.ts'
import {isStrength,strengthKey,strengthOf} from './cpu/opponent.ts'
import {goSizes,type GoSize} from './go.ts'
import type {Line} from './replay.ts'
import type {Local} from './local.ts'
import {isPlayer,type Player} from './player/identity.ts'
import type {Snapshot} from './rooms.ts'

export const modes=['cpu','online','shared','practice'] as const
export type Mode=typeof modes[number]
export type Finish={id:string;at:number}
export type Result=Finish&{
  kind:Kind
  mode:Mode
  side:Side
  winner:Side|null
  level?:Level
  reversiId?:string
  chessId?:string
  size?:GoSize
  ply:number
  reason:string
  line?:Line
  opponent?:Player
}
export type Summary={played:number;wins:number;losses:number;draws:number;rate:number|null}

export function newResultId(){
  return Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
}

// Copy only gameplay data. Room identifiers and credentials stay out of history.
function result(pos:Position,finish:Finish,mode:Mode,side:Side,cpu?:Strength,line?:Line):Result|null{
  if(!pos.outcome)return null
  return {id:finish.id,at:finish.at,kind:pos.kind,mode,side,winner:pos.outcome.winner,
    ...(line?{line}:{}),...(cpu?strengthOf(cpu):{}),...(pos.go?{size:pos.go.n}:{}),ply:pos.ply,reason:pos.outcome.reason}
}
export function localResult(game:Local,at=Date.now()){
  if(!game.id)return null
  return result(game.pos,{id:game.id,at},game.practice?'practice':game.cpu?'cpu':'shared',game.cpu?.human??0,game.cpu,game.line)
}
export function onlineResult(live:Snapshot){
  if(!live.paired||!live.finished)return null
  const row=result(live.game,live.finished,'online',live.side,undefined,live.line)
  return row&&isPlayer(live.opponent)?{...row,opponent:live.opponent}:row
}
export function validResult(data:unknown):data is Result{
  const r=data as Result
  return !!r&&typeof r.id==='string'&&/^[0-9a-f]{32}$/.test(r.id)&&
    Number.isSafeInteger(r.at)&&r.at>0&&r.at<=8640000000000000&&
    games.includes(r.kind)&&modes.includes(r.mode)&&(r.side===0||r.side===1)&&
    (r.mode!=='shared'||r.side===0)&&(r.winner===0||r.winner===1||r.winner===null)&&
    ((r.mode==='cpu'||r.mode==='practice')?isStrength(r,r.kind):r.level===undefined&&r.reversiId===undefined&&r.chessId===undefined)&&
    (r.kind==='go'?goSizes.some(n=>n===r.size):r.size===undefined)&&
    (r.opponent===undefined||r.mode==='online'&&isPlayer(r.opponent))&&
    Number.isSafeInteger(r.ply)&&r.ply>=0&&typeof r.reason==='string'&&r.reason.length<=150
}
export function mergeResults(a:Result[],b:Result[]){
  const known=new Map<string,Result>()
  for(const r of a)known.set(r.id,r)
  for(const r of b)if(validResult(r)&&!known.has(r.id))known.set(r.id,r)
  return [...known.values()].sort((x,y)=>y.at-x.at||y.id.localeCompare(x.id))
}
export function resultType(r:Result,side:Side=r.side){
  return r.winner===null?'draw':r.winner===side?'win':'loss'
}
export function summarize(rows:Result[],side?:Side):Summary{
  let wins=0,losses=0,draws=0
  for(const row of rows){
    const outcome=resultType(row,side)
    if(outcome==='win')wins++
    else if(outcome==='loss')losses++
    else draws++
  }
  const decided=wins+losses
  return {played:rows.length,wins,losses,draws,rate:decided?wins/decided:null}
}
export const rateText=(s:Summary)=>s.rate===null?'—':Math.round(s.rate*1000)/10+'%'
export const byLevel=(rows:Result[],key:string,mode:'cpu'|'practice'='cpu')=>summarize(rows.filter(r=>r.mode===mode&&strengthKey(r)===key))
