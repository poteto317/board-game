import {deal,firstStart,seatAt,seats,type Format,type Round,type Seat,type Start} from './model.ts'
import {apply,InvalidMahjong} from './round.ts'
import {wall,type Tile} from './tiles.ts'

export type Log={start:Start;steps:string[];award?:Seat}
export type Match={format:Format;past:Log[];log:Log;round:Round;done:boolean}
export function newMatch(format:Format,start=firstStart()):Match{
  return {format,past:[],log:{start,steps:[]},round:deal(start),done:false}
}
export function rankSeats(points:number[],quit?:Seat){
  return [...seats].sort((a,b)=>a===quit?1:b===quit?-1:points[b]-points[a]||a-b)
}
export const ranking=(r:Round)=>rankSeats(r.points,r.result?.quit)
export function standing(r:Round,seat:Seat){
  return place(r.points,seat,r.result?.quit)
}
export function place(points:number[],seat:Seat,quit?:Seat){
  const order=rankSeats(points,quit)
  const tie=points[order[0]]===points[order[1]]
  const outcome=seat===quit||points[seat]<points[order[0]]?'loss':tie?'draw':'win'
  return {rank:order.indexOf(seat)+1,outcome}
}
const repeat=(r:Round)=>r.result!.win?r.result!.win.seat===r.dealer:r.result!.tenpai?.includes(r.dealer)??true

export function awardSticks(r:Round,seat:Seat):Round{
  if(!r.sticks)return r
  if(!r.result)throw new InvalidMahjong()
  const points=r.points.slice(),delta=r.result.delta.slice()
  points[seat]+=1000*r.sticks
  delta[seat]+=1000*r.sticks
  return {...r,points,sticks:0,result:{...r.result,delta}}
}
export function finishRound(m:Match):Match{
  const r=m.round,end=r.result
  if(!end)throw new InvalidMahjong()
  const leader=ranking(r)[0]
  const last=r.number>=(m.format==='east'?3:7)
  const done=m.format==='single'||m.past.length>=31||end.quit!==undefined||
    r.points.some(p=>p<0)||last&&(!repeat(r)||end.win?.seat===r.dealer&&leader===r.dealer)
  if(!done||!r.sticks)return {...m,done}
  return {...m,done,round:awardSticks(r,leader),log:{...m.log,award:leader}}
}

export function nextRound(m:Match,pile:Tile[]=wall()):Match{
  const r=m.round
  if(!r.result||m.done)throw new InvalidMahjong()
  const change=repeat(r)?0:1
  const start:Start={wall:pile,number:r.number+change,dealer:seatAt(r.dealer+change),
    honba:change&&r.result.win?0:r.honba+1,sticks:r.sticks,points:r.points.slice()}
  return {...newMatch(m.format,start),past:[...m.past,m.log]}
}
export function step(m:Match,seat:Seat,key:string):Match{
  if(m.done)throw new InvalidMahjong()
  const round=apply(m.round,seat,key)
  const next={...m,round,log:{...m.log,steps:[...m.log.steps,seat+key]}}
  return round.result?finishRound(next):next
}
