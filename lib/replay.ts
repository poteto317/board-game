import {initial,play,size,type Action,type Position,type Side} from './game.ts'
import type {Result} from './results.ts'

// New games start at the standard initial position. A practice session
// or a game continued from an older version needs its exact starting state.
type Step=Action&{by?:Side}
export type Line={version:1;start?:Position;steps:Step[]}
export function beginLine(start?:Position):Line{
  return {version:1,...(start?{start}:{}),steps:[]}
}

// Store the move the rules actually applied, including forced promotions.
// During Go scoring, either player can act regardless of whose turn it is.
export function appendStep(line:Line,before:Position,action:Action,actor:Side,after:Position):Line{
  let step:Step
  if(before.go?.review){
    step={to:action.to,control:action.control,by:actor}
  }else if(action.control==='declare'){
    step={to:-1,control:'declare'}
  }else{
    if(!after.last)throw new Error('Missing move')
    step=after.last
  }
  return {...line,steps:[...line.steps,step]}
}

export function hasLine(r:Result){
  return r.line?.version===1&&Array.isArray(r.line.steps)
}

// A legacy or practice record can carry an initial snapshot. A damaged
// one should leave the result readable rather than take down the viewer.
function validStart(pos:Position,r:Result){
  const n=r.size??size(r.kind)
  if(pos.kind!==r.kind||pos.go?.n!==r.size||pos.outcome||
    !Number.isInteger(pos.ply)||pos.ply<0||pos.ply>r.ply||
    !Array.isArray(pos.cells)||pos.cells.length!==n*n||
    !pos.cells.every(cell=>typeof cell==='string')||(pos.turn!==0&&pos.turn!==1))return false
  if(pos.line&&!Array.isArray(pos.line)||pos.flips&&!Array.isArray(pos.flips))return false
  if(r.kind==='chess')return typeof pos.fen==='string'&&!!pos.repeats
  if(r.kind==='shogi'){
    const s=pos.shogi
    return !!s&&!!s.hands?.[0]&&!!s.hands?.[1]&&Array.isArray(s.history)&&typeof s.checks==='string'
  }
  if(r.kind==='go'){
    const g=pos.go,review=g?.review
    return !!g&&Array.isArray(g.captures)&&g.captures.length===2&&
      (!review||Array.isArray(review.dead)&&Array.isArray(review.neutral)&&Array.isArray(review.agreed))
  }
  return true
}

// Re-run the same rules as a live match so the returned positions are also
// playable (castling, ko, repetitions, hands). Only moves and passes advance
// the slider. Adjudication and scoring edits update the current position.
export function replayPositions(r:Result):Position[]|null{
  if(!hasLine(r))return null
  try{
    const {steps,start}=r.line!
    let pos=start??initial(r.kind,r.size)
    if(!validStart(pos,r))return null
    const frames=[pos]
    for(const step of steps){
      const actor=step.by??pos.turn
      if(actor!==0&&actor!==1)return null
      const next=play(pos,step,actor)
      if(next.ply===pos.ply)frames[frames.length-1]=next
      else frames.push(next)
      pos=next
    }
    if(pos.ply!==r.ply)return null
    if(pos.outcome){
      if(pos.outcome.winner!==r.winner||pos.outcome.reason!==r.reason)return null
    }else if(r.reason!=='投了'||r.winner===null)return null
    return frames
  }catch{return null}
}

export function canPractice(pos:Position){
  return !pos.outcome&&!pos.go?.review
}
