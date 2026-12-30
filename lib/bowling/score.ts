/** Ten-pin scoring over one player's balls, in the order they were thrown. */
export function frames(rolls:number[]):number[][]{
  const list:number[][]=[]
  let i=0
  for(let f=0;f<9&&i<rolls.length;f++){
    const size=rolls[i]===10?1:2
    list.push(rolls.slice(i,i+size))
    i+=size
  }
  if(i<rolls.length)list.push(rolls.slice(i,i+3))
  return list
}

const sum=(balls:number[])=>balls.reduce((a,b)=>a+b,0)
export const frameDone=(frame:number[],index:number)=>index<9?
  frame[0]===10||frame.length===2:frame.length===3||frame.length===2&&sum(frame)<10

// Frames with their bonus balls; `known` says whether every one has been thrown.
function scored(rolls:number[]){
  let start=0
  return frames(rolls).map((frame,i)=>{
    const strike=frame[0]===10,spare=!strike&&sum(frame.slice(0,2))===10
    const size=i<9?(strike?3:spare?3:2):frame.length
    const balls=rolls.slice(start,start+size)
    start+=frame.length
    return {score:sum(balls),known:frameDone(frame,i)&&balls.length===size}
  })
}

/** The running total after each of the ten frames, or null until it is settled. */
export function totals(rolls:number[]):(number|null)[]{
  const list=scored(rolls)
  let running:number|null=0
  return Array.from({length:10},(_,i)=>{
    const frame=list[i]
    running=running!==null&&frame?.known?running+frame.score:null
    return running
  })
}

export const total=(rolls:number[])=>sum(scored(rolls).map(frame=>frame.score))

export const finished=(rolls:number[])=>{
  const list=frames(rolls)
  return list.length===10&&frameDone(list[9],9)
}

/** Score sheet symbols: X for a strike, / for a spare, - for no pins. */
export function marks(frame:number[],index:number):string[]{
  let fresh=true,first=0
  return frame.map(pins=>{
    if(fresh&&pins===10){fresh=index===9;return 'X'}
    if(!fresh&&first+pins===10){fresh=true;return '/'}
    if(fresh){fresh=false;first=pins}else fresh=true
    return pins?String(pins):'-'
  })
}

/** One-based position for the scorecard, including the tenth frame's bonus balls. */
export function nextThrow(rolls:number[]){
  const list=frames(rolls),last=list.at(-1)
  if(last&&!frameDone(last,list.length-1))return {frame:list.length,ball:last.length+1}
  return list.length===10?null:{frame:list.length+1,ball:1}
}
