import {finished,frameDone,frames,total} from './score.ts'
import {clamp,limits,roll,type Shot,type Trace} from './physics.ts'

export type {Shot} from './physics.ts'
export type Feat='strike'|'spare'|'gutter'|null
// `fresh` marks a full rack that has not been bowled at. `n` numbers every ball.
export type Game={rolls:number[][];turn:number;pins:boolean[];fresh:boolean;over:boolean;n:number}

const rack=()=>Array<boolean>(10).fill(true)

export function start(players:number,turn=0):Game{
  return {rolls:Array.from({length:players},()=>[]),turn,pins:rack(),fresh:true,over:false,n:0}
}

const within=(value:unknown,limit:number)=>typeof value==='number'&&value>=-limit&&value<=limit

export function validShot(g:Game,shot:unknown):shot is Shot{
  if(g.over||!shot||typeof shot!=='object')return false
  const {x,aim,curve,power}=shot as Record<string,unknown>
  return within(x,limits.x)&&within(aim,limits.aim)&&within(curve,100)&&Number.isInteger(curve)&&
    typeof power==='number'&&Number.isInteger(power)&&power>=1&&power<=100
}

/** The hand is never perfect: the harder the throw, the wider it strays. */
export function scatter(shot:Shot,random:()=>number=Math.random):Shot{
  const spread=.4+shot.power*.016
  const aim=clamp(shot.aim+(random()*2-1)*spread,limits.aim)
  return {x:shot.x,aim,curve:shot.curve,power:shot.power}
}

export function bowl(g:Game,shot:Shot):{game:Game;trace:Trace;knocked:number;mark:Feat}|null{
  if(!validShot(g,shot))return null
  const trace=roll(g.pins,shot)
  const knocked=trace.down.length,left=g.pins.filter(Boolean).length-knocked
  const mine=[...g.rolls[g.turn],knocked]
  const rolls=g.rolls.map((list,i)=>i===g.turn?mine:list)
  const list=frames(mine),index=list.length-1
  const done=frameDone(list[index],index)
  const mark:Feat=left===0?g.fresh?'strike':'spare':trace.gutter?'gutter':null
  // A new rack after each frame, and within the tenth once all pins are down.
  const reset=done||left===0
  const pins=reset?rack():g.pins.map((up,i)=>up&&!trace.down.includes(i))
  const over=rolls.every(finished)
  const turn=done&&!over?(g.turn+1)%g.rolls.length:g.turn
  return {game:{rolls,turn,pins,fresh:reset,over,n:g.n+1},trace,knocked,mark}
}

export function winners(g:Game){
  const scores=g.rolls.map(total),best=Math.max(...scores)
  return scores.flatMap((score,i)=>score===best?[i]:[])
}
