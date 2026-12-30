import {free,nearest,simulate,table,type Balls,type Shot,type Trace} from './physics.ts'

export type Group='solid'|'stripe'
export type Game={balls:Balls;players:1|2;turn:0|1;groups:[Group|null,Group|null];hand:boolean;
  shots:number;fouls:number;over:boolean;winner:0|1|null}
export type Move=Shot&{x?:number;y?:number}

export const home={x:220,y:table.h/2}
const rowGap=Math.sqrt(3)*table.r+.05,apex=700
export const eightSpot={x:apex+rowGap*2,y:table.h/2}

export const groupOf=(ball:number):Group|null=>ball>0&&ball<8?'solid':ball>8&&ball<16?'stripe':null
export const onTable=(balls:Balls,group:Group)=>balls.filter((b,i)=>b&&groupOf(i)===group).length

export function rack(players:1|2,turn:0|1=0,random:()=>number=Math.random):Game{
  const others=[1,2,3,4,5,6,7,9,10,11,12,13,14,15]
  for(let i=others.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    ;[others[i],others[j]]=[others[j],others[i]]
  }
  const balls:Balls=Array(16).fill(null)
  balls[0]={...home}
  let slot=0
  for(let row=0;row<5;row++)for(let i=0;i<=row;i++,slot++){
    // Slot 4 is the centre of the third row.
    const id=slot===4?8:others.pop()!
    balls[id]={x:apex+rowGap*row,y:table.h/2+(i-row/2)*(table.r*2+.1)}
  }
  return {balls,players,turn,groups:[null,null],hand:false,shots:0,fouls:0,over:false,winner:null}
}

export function validMove(g:Game,move:unknown):move is Move{
  if(g.over||!move||typeof move!=='object')return false
  const {dx,dy,power,x,y}=move as Record<string,unknown>
  if(typeof dx!=='number'||typeof dy!=='number'||!(Math.abs(Math.sqrt(dx*dx+dy*dy)-1)<=1e-6))return false
  if(typeof power!=='number'||!Number.isInteger(power)||power<1||power>100)return false
  if(x===undefined&&y===undefined)return true
  return g.hand&&typeof x==='number'&&typeof y==='number'&&free(g.balls,{x,y},0)
}

/** The ball the cue must touch first, judged on the table before the shot. */
export function legalFirst(g:Game,ball:number){
  if(g.players===1){
    const others=g.balls.some((b,i)=>b&&i!==0&&i!==8)
    return ball!==8||!others
  }
  const group=g.groups[g.turn]
  if(!group)return ball!==8
  return onTable(g.balls,group)?groupOf(ball)===group:ball===8
}

function spotEight(balls:Balls){
  balls[8]=nearest(balls,eightSpot)
}

/** The table as the shot starts, with the cue ball where the player put it. */
export function placed(balls:Balls,move:Move):Balls{
  const next=balls.slice()
  if(move.x!==undefined&&move.y!==undefined)next[0]={x:move.x,y:move.y}
  return next
}

export function shoot(g:Game,move:unknown,record=false):{game:Game;trace:Trace;foul:boolean}|null{
  if(!validMove(g,move))return null
  const trace=simulate(placed(g.balls,move),move,record)
  const balls=trace.balls.slice(),{potted,first}=trace
  const scratch=potted.includes(0),eight=potted.includes(8),breaking=g.shots===0
  let foul=scratch||first===null||!legalFirst(g,first)
  const next:Game={...g,balls,shots:g.shots+1,groups:[g.groups[0],g.groups[1]]}

  if(g.players===1){
    if(eight&&balls.some((b,i)=>b&&i!==0)){spotEight(balls);foul=true}
    next.over=!balls.some((b,i)=>b&&i!==0)
  }else if(eight&&breaking){
    spotEight(balls)
  }else if(eight){
    const group=g.groups[g.turn]
    const won=!foul&&!!group&&!onTable(g.balls,group)
    next.over=true
    next.winner=won?g.turn:g.turn?0:1
  }
  if(scratch)balls[0]=nearest(balls,home)
  if(foul)next.fouls++
  next.hand=foul&&!next.over

  if(g.players===2&&!next.over){
    const objects=potted.filter(i=>groupOf(i))
    let group=next.groups[g.turn]
    if(!group&&!foul&&!breaking&&objects.length){
      group=groupOf(objects[0])!
      next.groups[g.turn]=group
      next.groups[g.turn?0:1]=group==='solid'?'stripe':'solid'
    }
    const keeps=!foul&&objects.some(i=>!group||groupOf(i)===group)
    if(!keeps)next.turn=g.turn?0:1
  }
  return {game:next,trace,foul}
}

export function ownPotted(g:Game,seat:0|1){
  const group=g.groups[seat]
  return group?7-onTable(g.balls,group):0
}
